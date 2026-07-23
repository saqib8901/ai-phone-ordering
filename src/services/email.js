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

  /**
   * Send a post-call summary email to the business owner.
   */
  async sendCallSummaryEmail({ to, callerPhone, duration, summary, businessName = 'Sakki Computers & Security', callSid }) {
    if (!this.isEnabled) {
      console.warn('[Email] Cannot send call summary — email not configured');
      return { success: false, error: 'Email not configured' };
    }

    const durationStr = duration
      ? `${Math.floor(duration / 60)}m ${duration % 60}s`
      : 'Unknown';

    const timestamp = new Date().toLocaleString('en-US', {
      timeZone: 'America/New_York',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #1a1a2e; color: white; padding: 20px 24px; border-radius: 8px 8px 0 0; }
          .header h2 { margin: 0 0 4px; font-size: 20px; }
          .header p { margin: 0; opacity: 0.7; font-size: 13px; }
          .body { background: #f9f9fb; border: 1px solid #e0e0e0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px; }
          .meta { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
          .meta-item { background: white; border: 1px solid #e0e0e0; border-radius: 6px; padding: 10px 16px; flex: 1; min-width: 120px; }
          .meta-item label { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; color: #888; margin-bottom: 2px; }
          .meta-item span { font-weight: 600; font-size: 15px; }
          .summary-box { background: white; border-left: 4px solid #4f46e5; border-radius: 0 6px 6px 0; padding: 16px 18px; margin-top: 4px; }
          .summary-box h3 { margin: 0 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; color: #4f46e5; }
          .summary-box p { margin: 0; font-size: 15px; line-height: 1.6; }
          .footer { text-align: center; padding: 16px; font-size: 12px; color: #999; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>New Call &mdash; ${businessName}</h2>
            <p>${timestamp} EST</p>
          </div>
          <div class="body">
            <div class="meta">
              <div class="meta-item">
                <label>Caller</label>
                <span>${callerPhone}</span>
              </div>
              <div class="meta-item">
                <label>Duration</label>
                <span>${durationStr}</span>
              </div>
            </div>
            <div class="summary-box">
              <h3>Call Summary</h3>
              <p>${summary || 'No summary available.'}</p>
            </div>
          </div>
          <div class="footer">Sent by your AI receptionist &middot; Call ID: ${callSid || 'N/A'}</div>
        </div>
      </body>
      </html>
    `;

    try {
      const info = await this.transporter.sendMail({
        from: `"${businessName} AI Receptionist" <${process.env.SMTP_USER}>`,
        to,
        subject: `New call from ${callerPhone} — ${businessName}`,
        html,
      });
      console.log(`[Email] Call summary sent to ${to}:`, info.messageId);
      return { success: true, messageId: info.messageId };
    } catch (err) {
      console.error('[Email] sendCallSummaryEmail error:', err.message);
      return { success: false, error: err.message };
    }
  }

  async sendVoicemailEmail({ to, callerPhone, playbackUrl, duration, callSid, businessName = 'Sakki Computers & Security' }) {
    if (!this.isEnabled) {
      console.warn('[Email] Cannot send voicemail — email not configured');
      return { success: false, error: 'Email not configured' };
    }

    const durationStr = duration ? `${duration}s` : 'Unknown';
    const timestamp = new Date().toLocaleString('en-US', {
      timeZone: 'America/New_York',
      weekday: 'short', month: 'short', day: 'numeric',
      year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
    });

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #0f4c81; color: white; padding: 20px 24px; border-radius: 8px 8px 0 0; }
          .header h2 { margin: 0 0 4px; font-size: 20px; }
          .header p { margin: 0; opacity: 0.7; font-size: 13px; }
          .body { background: #f9f9fb; border: 1px solid #e0e0e0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px; }
          .meta { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
          .meta-item { background: white; border: 1px solid #e0e0e0; border-radius: 6px; padding: 10px 16px; flex: 1; min-width: 120px; }
          .meta-item label { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; color: #888; margin-bottom: 2px; }
          .meta-item span { font-weight: 600; font-size: 15px; }
          .play-btn { display: inline-block; background: #0f4c81; color: white; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 15px; margin-top: 8px; }
          .footer { text-align: center; padding: 16px; font-size: 12px; color: #999; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>New Voicemail &mdash; ${businessName}</h2>
            <p>${timestamp} EST</p>
          </div>
          <div class="body">
            <div class="meta">
              <div class="meta-item">
                <label>Caller</label>
                <span>${callerPhone}</span>
              </div>
              <div class="meta-item">
                <label>Duration</label>
                <span>${durationStr}</span>
              </div>
            </div>
            <p style="margin: 0 0 8px; font-weight: 600;">Listen to voicemail:</p>
            <a class="play-btn" href="${playbackUrl}">&#9654; Play Voicemail</a>
          </div>
          <div class="footer">Sent by your AI receptionist &middot; Call ID: ${callSid || 'N/A'}</div>
        </div>
      </body>
      </html>
    `;

    try {
      const info = await this.transporter.sendMail({
        from: `"${businessName} AI Receptionist" <${process.env.SMTP_USER}>`,
        to,
        subject: `New voicemail from ${callerPhone} — ${businessName}`,
        html,
      });
      console.log(`[Email] Voicemail notification sent to ${to}:`, info.messageId);
      return { success: true, messageId: info.messageId };
    } catch (err) {
      console.error('[Email] sendVoicemailEmail error:', err.message);
      return { success: false, error: err.message };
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

  async sendAfterHoursMessage({ to, callerPhone, callerName, message, businessName = 'Sakki Computers & Security', callSid }) {
    if (!this.isEnabled) {
      console.warn('[Email] Cannot send after-hours message — email not configured');
      return { success: false, error: 'Email not configured' };
    }

    const timestamp = new Date().toLocaleString('en-US', {
      timeZone: 'America/New_York',
      weekday: 'short', month: 'short', day: 'numeric',
      year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
    });

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #0f4c81; color: white; padding: 20px 24px; border-radius: 8px 8px 0 0; }
          .header h2 { margin: 0 0 4px; font-size: 20px; }
          .header p { margin: 0; opacity: 0.7; font-size: 13px; }
          .body { background: #f9f9fb; border: 1px solid #e0e0e0; border-top: none; padding: 24px; border-radius: 0 0 8px 8px; }
          .meta { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
          .meta-item { background: white; border: 1px solid #e0e0e0; border-radius: 6px; padding: 10px 16px; flex: 1; min-width: 120px; }
          .meta-item label { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; color: #888; margin-bottom: 2px; }
          .meta-item span { font-weight: 600; font-size: 15px; }
          .message-box { background: white; border: 1px solid #e0e0e0; border-radius: 6px; padding: 16px; margin-top: 8px; }
          .message-box p { margin: 0; font-size: 15px; }
          .footer { text-align: center; padding: 16px; font-size: 12px; color: #999; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h2>After-Hours Message &mdash; ${businessName}</h2>
            <p>${timestamp} EST</p>
          </div>
          <div class="body">
            <div class="meta">
              <div class="meta-item">
                <label>Caller Name</label>
                <span>${callerName}</span>
              </div>
              <div class="meta-item">
                <label>Phone Number</label>
                <span>${callerPhone}</span>
              </div>
            </div>
            <p style="margin: 0 0 8px; font-weight: 600;">Message:</p>
            <div class="message-box">
              <p>${message}</p>
            </div>
          </div>
          <div class="footer">Sent by your AI receptionist &middot; Call ID: ${callSid || 'N/A'}</div>
        </div>
      </body>
      </html>
    `;

    try {
      const info = await this.transporter.sendMail({
        from: `"${businessName} AI Receptionist" <${process.env.SMTP_USER}>`,
        to,
        subject: `After-Hours Message from ${callerName} (${callerPhone})`,
        html,
      });
      console.log(`[Email] After-hours message sent to ${to}:`, info.messageId);
      return { success: true, messageId: info.messageId };
    } catch (err) {
      console.error('[Email] sendAfterHoursMessage error:', err.message);
      return { success: false, error: err.message };
    }
  }
}

// Export singleton instance
module.exports = new EmailService();
