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
    additionalNotes = ''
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
                <label>Patient Name:</label>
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
                <p>AI Phone Receptionist (Sarah)</p>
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
        from: `"Posh Dental AI Receptionist" <${process.env.SMTP_USER}>`,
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
}

// Export singleton instance
module.exports = new EmailService();
