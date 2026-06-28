// src/services/email.js
// Email service for appointment notifications using nodemailer

const nodemailer = require('nodemailer');

class EmailService {
  constructor() {
    this.transporter = null;
    this.isEnabled = false;

    // Only initialize if all required SMTP env vars are present
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      try {
        this.transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: parseInt(process.env.SMTP_PORT) || 587,
          secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
          }
        });
        this.isEnabled = true;
        console.log('[Email] Email service initialized successfully');
      } catch (error) {
        console.error('[Email] Failed to initialize email service:', error.message);
        this.isEnabled = false;
      }
    } else {
      console.warn('[Email] Email service not configured (missing SMTP environment variables)');
    }
  }

  isConfigured() {
    return this.isEnabled;
  }

  async sendAppointmentNotification({
    to,
    patientName,
    patientPhone,
    serviceType,
    preferredDate,
    preferredTime,
    isEmergency = false,
    additionalNotes = '',
    businessName = null
  }) {
    if (!this.isEnabled) {
      console.warn('[Email] Email service not configured');
      return { success: false, error: 'Email not configured' };
    }

    try {
      const subject = isEmergency
        ? `🚨 EMERGENCY: New Appointment Request - ${patientName}`
        : `New Appointment Request - ${patientName}`;

      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: #2c5aa0; color: white; padding: 20px; text-align: center; }
            .content { background: #f9f9f9; padding: 20px; border: 1px solid #ddd; }
            .field { margin: 10px 0; padding: 10px; background: white; border-left: 4px solid #2c5aa0; }
            .field label { font-weight: bold; color: #2c5aa0; }
            .emergency { background: #fff3cd; border-left-color: #dc3545; }
            .footer { text-align: center; padding: 20px; font-size: 12px; color: #777; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>📞 New Appointment Request</h1>
              ${isEmergency ? '<p style="font-size: 18px; margin: 10px 0;">⚠️ EMERGENCY CASE</p>' : ''}
            </div>
            <div class="content">
              <div class="field ${isEmergency ? 'emergency' : ''}">
                <label>Customer Name:</label>
                <p>${patientName}</p>
              </div>
              <div class="field">
                <label>Phone Number:</label>
                <p><a href="tel:${patientPhone}">${patientPhone}</a></p>
              </div>
              <div class="field">
                <label>Service Requested:</label>
                <p>${serviceType}</p>
              </div>
              <div class="field">
                <label>Preferred Date:</label>
                <p>${preferredDate || 'ASAP (Emergency)'}</p>
              </div>
              <div class="field">
                <label>Preferred Time:</label>
                <p>${preferredTime || 'Any time available'}</p>
              </div>
              ${additionalNotes ? `
              <div class="field">
                <label>Additional Notes:</label>
                <p>${additionalNotes}</p>
              </div>
              ` : ''}
              <div class="field">
                <label>Received Via:</label>
                <p>${businessName || 'AI Phone Receptionist'}</p>
              </div>
              <div class="field">
                <label>Timestamp:</label>
                <p>${new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })} EST</p>
              </div>
            </div>
            <div class="footer">
              <p>This appointment request was received via your AI phone system.</p>
              <p>Please call the patient to confirm the appointment details.</p>
            </div>
          </div>
        </body>
        </html>
      `;

      const info = await this.transporter.sendMail({
        from: `"${businessName || 'AI Receptionist'}" <${process.env.SMTP_USER}>`,
        to: to,
        subject: subject,
        html: html
      });

      console.log('[Email] Appointment notification sent:', info.messageId);
      return { success: true, messageId: info.messageId };

    } catch (error) {
      console.error('[Email] Send error:', error);
      return { success: false, error: error.message };
    }
  }

  // Test email configuration
  async testConnection() {
    if (!this.isEnabled) {
      return { success: false, error: 'Email not configured' };
    }

    try {
      await this.transporter.verify();
      return { success: true, message: 'Email service is ready' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  // NEW: Send phone request notification to admin
  async sendPhoneRequestNotification(adminEmail, tenant, requestId) {
    if (!this.isEnabled) {
      console.warn('[Email] Cannot send phone request notification - email not configured');
      return { success: false, error: 'Email not configured' };
    }

    const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
    const subject = `New Phone Number Request - ${tenant.business_name}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #3B82F6;">New Phone Number Request</h2>
        <p>A new business has requested a phone number:</p>

        <div style="background-color: #f3f4f6; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <p><strong>Business Name:</strong> ${tenant.business_name}</p>
          <p><strong>Business Type:</strong> ${tenant.business_type}</p>
          <p><strong>Contact Email:</strong> ${tenant.email || 'Not provided'}</p>
          <p><strong>Contact Phone:</strong> ${tenant.phone_number || 'Not provided'}</p>
          <p><strong>Request ID:</strong> #${requestId}</p>
        </div>

        <p>Please review and approve this request in the admin portal.</p>

        <a href="${baseUrl}/admin/phone-requests/${requestId}"
           style="display: inline-block; background-color: #3B82F6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin-top: 10px;">
          Review Request
        </a>

        <p style="margin-top: 30px; font-size: 12px; color: #6B7280;">
          This is an automated notification from your AI Phone Receptionist platform.
        </p>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: adminEmail,
        subject,
        html
      });
      console.log(`[Email] Phone request notification sent to ${adminEmail}`);
      return { success: true };
    } catch (error) {
      console.error('[Email] Failed to send phone request notification:', error);
      return { success: false, error: error.message };
    }
  }

  // NEW: Send phone assigned notification to tenant
  async sendPhoneAssignedNotification(tenantEmail, phoneNumber, businessName) {
    if (!this.isEnabled) {
      console.warn('[Email] Cannot send phone assigned notification - email not configured');
      return { success: false, error: 'Email not configured' };
    }

    const baseUrl = process.env.BASE_URL || 'http://localhost:3000';
    const subject = `Your Phone Number is Ready! - ${businessName}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #10B981;">🎉 Your Phone Number is Ready!</h2>
        <p>Great news! Your phone number has been assigned and is ready to use.</p>

        <div style="background-color: #ECFDF5; padding: 20px; border-radius: 8px; margin: 20px 0; text-align: center;">
          <p style="font-size: 14px; color: #6B7280; margin-bottom: 5px;">Your AI Receptionist Number:</p>
          <p style="font-size: 32px; font-weight: bold; color: #10B981; margin: 10px 0;">${phoneNumber}</p>
        </div>

        <h3>Next Steps:</h3>
        <ol style="line-height: 1.8;">
          <li>Select your AI agent type (Restaurant, Dental, Salon, or General Business)</li>
          <li>Customize your AI with specific business instructions</li>
          <li>Test your AI receptionist with a test call</li>
          <li>Go live and start taking calls!</li>
        </ol>

        <a href="${baseUrl}/dashboard"
           style="display: inline-block; background-color: #10B981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin-top: 10px;">
          Go to Dashboard
        </a>

        <p style="margin-top: 30px; font-size: 12px; color: #6B7280;">
          Need help? Contact support at ${process.env.ADMIN_EMAIL || 'support@example.com'}
        </p>
      </div>
    `;

    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: tenantEmail,
        subject,
        html
      });
      console.log(`[Email] Phone assigned notification sent to ${tenantEmail}`);
      return { success: true };
    } catch (error) {
      console.error('[Email] Failed to send phone assigned notification:', error);
      return { success: false, error: error.message };
    }
  }
}

// Export singleton instance
module.exports = new EmailService();
