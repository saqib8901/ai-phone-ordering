// src/routes/appointments.js
const express = require('express');
const router = express.Router();
const dbMulti = require('../lib/database-multitenant');
const { requireAuth } = require('../middleware/auth');

/**
 * GET /api/appointments/:tenantId
 * Get appointment requests for a tenant
 */
router.get('/:tenantId', requireAuth, (req, res) => {
  try {
    const { tenantId } = req.params;
    const tenantIdInt = parseInt(tenantId);

    // Authorization: User must belong to this tenant OR be admin
    if (req.user.role !== 'admin' && req.user.tenantId !== tenantIdInt) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions'
      });
    }

    const appointments = dbMulti.getAppointmentRequestsByTenant(tenantIdInt);

    // Convert SQLite boolean integers to actual booleans
    const formattedAppointments = appointments.map(apt => ({
      id: apt.id,
      patientName: apt.patient_name,
      patientPhone: apt.patient_phone,
      serviceType: apt.service_type,
      preferredDate: apt.preferred_date,
      preferredTime: apt.preferred_time,
      isEmergency: apt.is_emergency === 1,
      isNewPatient: apt.is_new_patient === 1,
      additionalNotes: apt.additional_notes,
      status: apt.status,
      emailSent: apt.email_sent === 1,
      emailSentAt: apt.email_sent_at,
      createdAt: apt.created_at,
      callSid: apt.call_sid
    }));

    res.json({
      success: true,
      appointments: formattedAppointments
    });

  } catch (error) {
    console.error('[Appointments] Get appointments error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/appointments/:tenantId/:id
 * Get single appointment request by ID
 */
router.get('/:tenantId/:id', requireAuth, (req, res) => {
  try {
    const { tenantId, id } = req.params;
    const tenantIdInt = parseInt(tenantId);
    const appointmentId = parseInt(id);

    // Authorization: User must belong to this tenant OR be admin
    if (req.user.role !== 'admin' && req.user.tenantId !== tenantIdInt) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions'
      });
    }

    const appointment = dbMulti.getAppointmentRequestById(appointmentId);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        error: 'Appointment not found'
      });
    }

    // Verify appointment belongs to this tenant
    if (appointment.tenant_id !== tenantIdInt) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions'
      });
    }

    const formattedAppointment = {
      id: appointment.id,
      patientName: appointment.patient_name,
      patientPhone: appointment.patient_phone,
      serviceType: appointment.service_type,
      preferredDate: appointment.preferred_date,
      preferredTime: appointment.preferred_time,
      isEmergency: appointment.is_emergency === 1,
      isNewPatient: appointment.is_new_patient === 1,
      additionalNotes: appointment.additional_notes,
      status: appointment.status,
      emailSent: appointment.email_sent === 1,
      emailSentAt: appointment.email_sent_at,
      createdAt: appointment.created_at,
      callSid: appointment.call_sid
    };

    res.json({
      success: true,
      appointment: formattedAppointment
    });

  } catch (error) {
    console.error('[Appointments] Get appointment error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * PUT /api/appointments/:tenantId/:id/status
 * Update appointment status
 */
router.put('/:tenantId/:id/status', requireAuth, (req, res) => {
  try {
    const { tenantId, id } = req.params;
    const { status } = req.body;
    const tenantIdInt = parseInt(tenantId);
    const appointmentId = parseInt(id);

    // Authorization: User must belong to this tenant OR be admin
    if (req.user.role !== 'admin' && req.user.tenantId !== tenantIdInt) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions'
      });
    }

    // Validate status
    const validStatuses = ['pending', 'confirmed', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        error: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
      });
    }

    const appointment = dbMulti.getAppointmentRequestById(appointmentId);

    if (!appointment) {
      return res.status(404).json({
        success: false,
        error: 'Appointment not found'
      });
    }

    // Verify appointment belongs to this tenant
    if (appointment.tenant_id !== tenantIdInt) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions'
      });
    }

    // Update status
    dbMulti.updateAppointmentStatus(appointmentId, status);

    // Log activity
    dbMulti.logActivity({
      tenantId: tenantIdInt,
      userId: req.user.id,
      action: 'appointment_status_updated',
      resourceType: 'appointment_request',
      resourceId: appointmentId,
      details: JSON.stringify({
        oldStatus: appointment.status,
        newStatus: status
      }),
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Appointment status updated successfully'
    });

  } catch (error) {
    console.error('[Appointments] Update status error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

module.exports = router;
