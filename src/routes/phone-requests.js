// src/routes/phone-requests.js
// API routes for phone number request management

const express = require('express');
const router = express.Router();
const { requireAuth, requireAdmin } = require('../middleware/auth');
const dbMulti = require('../lib/database-multitenant');
const emailService = require('../services/email');
const wsService = require('../services/websocket');

/**
 * POST /api/phone-requests
 * Create a new phone number request
 * Requires authentication
 */
router.post('/phone-requests', requireAuth, async (req, res) => {
  try {
    const { notes } = req.body;
    const userId = req.user.id;
    const tenantId = req.user.tenantId;

    // Validate user has a tenant
    if (!tenantId) {
      return res.status(400).json({ error: 'No tenant associated with user' });
    }

    // Check if pending request already exists
    const existing = dbMulti.getPhoneRequestsByTenant(tenantId);
    const hasPending = existing.some(r => r.status === 'pending');

    if (hasPending) {
      return res.status(400).json({ error: 'You already have a pending request. Please wait for admin approval.' });
    }

    // Check if tenant already has a phone number
    const tenant = dbMulti.getTenant(tenantId);
    if (tenant.twilio_phone_number) {
      return res.status(400).json({ error: 'You already have a phone number assigned' });
    }

    // Create the request
    const result = dbMulti.createPhoneRequest(tenantId, userId, notes || null);
    const requestId = result.lastInsertRowid;

    console.log(`[Phone Request] Created request ${requestId} for tenant ${tenantId}`);

    // Create admin notification
    dbMulti.createNotification(
      'phone_request',
      'New Phone Number Request',
      `${tenant.business_name} (${tenant.business_type}) requested a phone number`,
      'phone_request',
      requestId,
      'normal',
      `/admin/phone-requests/${requestId}`
    );

    // Send email to admin
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
    try {
      await emailService.sendPhoneRequestNotification(adminEmail, tenant, requestId);
      console.log(`[Phone Request] Sent email notification to ${adminEmail}`);
    } catch (emailError) {
      console.error('[Phone Request] Email error:', emailError);
      // Don't fail the request if email fails
    }

    // Broadcast via WebSocket to admins
    wsService.broadcastPhoneRequest({
      id: requestId,
      tenantId,
      businessName: tenant.business_name,
      businessType: tenant.business_type
    });

    // Log activity
    dbMulti.logActivity({
      tenantId,
      userId,
      action: 'phone_request_created',
      resourceType: 'phone_request',
      resourceId: requestId,
      details: `Requested phone number with notes: ${notes || 'none'}`,
      ipAddress: req.ip
    });

    res.json({ success: true, requestId });
  } catch (error) {
    console.error('[Phone Request] Error:', error);
    res.status(500).json({ error: 'Failed to create phone number request' });
  }
});

/**
 * GET /api/phone-requests
 * Get phone number requests
 * Admin sees all requests, tenant users see only their own
 */
router.get('/phone-requests', requireAuth, (req, res) => {
  try {
    let requests;

    if (req.user.role === 'admin') {
      // Admin sees all requests
      requests = dbMulti.getAllPhoneRequests();
      console.log(`[Phone Request] Admin fetched ${requests.length} requests`);
    } else {
      // Tenant users see only their requests
      if (!req.user.tenantId) {
        return res.status(403).json({ error: 'Access denied' });
      }
      requests = dbMulti.getPhoneRequestsByTenant(req.user.tenantId);
      console.log(`[Phone Request] Tenant ${req.user.tenantId} fetched ${requests.length} requests`);
    }

    res.json({ requests });
  } catch (error) {
    console.error('[Phone Request] Error fetching requests:', error);
    res.status(500).json({ error: 'Failed to get requests' });
  }
});

/**
 * GET /api/phone-requests/:id
 * Get a specific phone request by ID
 */
router.get('/phone-requests/:id', requireAuth, (req, res) => {
  try {
    const { id } = req.params;
    const request = dbMulti.getPhoneRequestById(parseInt(id));

    if (!request) {
      return res.status(404).json({ error: 'Request not found' });
    }

    // Authorization check
    if (req.user.role !== 'admin' && req.user.tenantId !== request.tenant_id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json({ request });
  } catch (error) {
    console.error('[Phone Request] Error fetching request:', error);
    res.status(500).json({ error: 'Failed to get request' });
  }
});

/**
 * PUT /api/phone-requests/:id/approve
 * Approve a phone number request and assign phone number
 * Admin only
 */
router.put('/phone-requests/:id/approve', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { phoneNumber, adminNotes } = req.body;

    // Validate phone number (E.164 format)
    if (!phoneNumber || !/^\+[1-9]\d{1,14}$/.test(phoneNumber)) {
      return res.status(400).json({
        error: 'Invalid phone number format. Use E.164 format: +1234567890'
      });
    }

    // Check if phone number already assigned
    const existing = dbMulti.getTenantByPhone(phoneNumber);
    if (existing) {
      return res.status(400).json({
        error: `Phone number already assigned to ${existing.business_name}`
      });
    }

    // Get request details
    const request = dbMulti.getPhoneRequestById(parseInt(id));
    if (!request) {
      return res.status(404).json({ error: 'Request not found' });
    }

    if (request.status !== 'pending') {
      return res.status(400).json({ error: 'Request has already been reviewed' });
    }

    // Update request status
    dbMulti.updatePhoneRequest(id, 'approved', adminNotes, req.user.id);
    console.log(`[Phone Request] Request ${id} approved by admin ${req.user.id}`);

    // Assign phone number to tenant
    dbMulti.updateTenantPhone(request.tenant_id, phoneNumber);
    console.log(`[Phone Request] Assigned ${phoneNumber} to tenant ${request.tenant_id}`);

    // Send notification email to tenant
    try {
      await emailService.sendPhoneAssignedNotification(
        request.requester_email,
        phoneNumber,
        request.business_name
      );
      console.log(`[Phone Request] Sent assignment email to ${request.requester_email}`);
    } catch (emailError) {
      console.error('[Phone Request] Email error:', emailError);
    }

    // Broadcast via WebSocket
    wsService.broadcastPhoneRequestApproved({
      requestId: parseInt(id),
      tenantId: request.tenant_id,
      phoneNumber,
      businessName: request.business_name
    });

    // Log activity
    dbMulti.logActivity({
      tenantId: request.tenant_id,
      userId: req.user.id,
      action: 'phone_request_approved',
      resourceType: 'phone_request',
      resourceId: parseInt(id),
      details: `Approved and assigned ${phoneNumber}`,
      ipAddress: req.ip
    });

    res.json({ success: true });
  } catch (error) {
    console.error('[Phone Request Approval] Error:', error);
    res.status(500).json({ error: 'Failed to approve request' });
  }
});

/**
 * PUT /api/phone-requests/:id/reject
 * Reject a phone number request
 * Admin only
 */
router.put('/phone-requests/:id/reject', requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const { adminNotes } = req.body;

    // Get request details
    const request = dbMulti.getPhoneRequestById(parseInt(id));
    if (!request) {
      return res.status(404).json({ error: 'Request not found' });
    }

    if (request.status !== 'pending') {
      return res.status(400).json({ error: 'Request has already been reviewed' });
    }

    // Update request status
    dbMulti.updatePhoneRequest(id, 'rejected', adminNotes, req.user.id);
    console.log(`[Phone Request] Request ${id} rejected by admin ${req.user.id}`);

    // Log activity
    dbMulti.logActivity({
      tenantId: request.tenant_id,
      userId: req.user.id,
      action: 'phone_request_rejected',
      resourceType: 'phone_request',
      resourceId: parseInt(id),
      details: `Rejected with reason: ${adminNotes || 'none'}`,
      ipAddress: req.ip
    });

    res.json({ success: true });
  } catch (error) {
    console.error('[Phone Request Rejection] Error:', error);
    res.status(500).json({ error: 'Failed to reject request' });
  }
});

module.exports = router;
