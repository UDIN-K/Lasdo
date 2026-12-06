const net = require('net');
const tls = require('tls');
const { BANK_TRANSFER_INFO, BUSINESS_INFO } = require('../config/constants');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatRupiah(amount) {
  const num = Number(amount) || 0;
  return `Rp ${num.toLocaleString('id-ID')}`;
}

function buildBookingConfirmationEmail(booking) {
  const customerName = booking.customer_name || 'Pelanggan';
  const bookingCode = booking.booking_code || '-';
  const totalFormatted = formatRupiah(booking.total_price);
  const paymentMethod =
    booking.payment_method === 'Transfer Bank' ? 'Transfer Bank' : 'QRIS';
  const virtualAccount =
    paymentMethod === 'Transfer Bank'
      ? `${booking.virtual_account_number || BANK_TRANSFER_INFO.virtualAccount} (${BANK_TRANSFER_INFO.bankName} · Rek. ${BANK_TRANSFER_INFO.accountNumber})`
      : '-';

  const subject = `Pemesanan Berhasil - ${bookingCode}`;

  const text = [
    'Pemesanan Berhasil',
    '',
    `Halo ${customerName},`,
    '',
    `Terima kasih anda telah menyelesaikan transaksi di ${BUSINESS_INFO.name}. Pembayaran menggunakan ${paymentMethod} telah berhasil.`,
    '',
    'Berikut detail pembayaranmu:',
    `ID Transaksi         : ${bookingCode}`,
    `Total Bayar          : ${totalFormatted}`,
    `Metode Pembayaran    : ${paymentMethod}`,
    `No. Virtual Account  : ${virtualAccount}`,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#222222;">
  <div style="max-width:680px;margin:0 auto;padding:28px 24px;background-color:#ffffff;">
    <h1 style="margin:0 0 18px 0;font-size:21px;line-height:1.3;font-weight:700;color:#222222;">
      Pemesanan Berhasil
    </h1>

    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.5;color:#333333;">
      Halo ${escapeHtml(customerName)},
    </p>

    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.5;color:#333333;">
      Terima kasih anda telah menyelesaikan transaksi di ${escapeHtml(BUSINESS_INFO.name)}. Pembayaran menggunakan ${escapeHtml(paymentMethod)} telah berhasil.
    </p>

    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.5;color:#333333;">
      Berikut detail pembayaranmu:
    </p>

    <div style="background-color:#ffffff;border:1px solid #e5e5e5;border-radius:14px;box-shadow:0 1px 4px rgba(0,0,0,0.06);padding:16px 20px;">
      <table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px;line-height:1.55;">
        <tr>
          <td style="width:190px;padding:3px 12px 3px 0;font-weight:700;color:#000000;vertical-align:top;">
            ID Transaksi
          </td>
          <td style="padding:3px 0;font-weight:400;color:#222222;vertical-align:top;">
            ${escapeHtml(bookingCode)}
          </td>
        </tr>
        <tr>
          <td style="width:190px;padding:3px 12px 3px 0;font-weight:700;color:#000000;vertical-align:top;">
            Total Bayar
          </td>
          <td style="padding:3px 0;font-weight:700;color:#000000;vertical-align:top;">
            ${escapeHtml(totalFormatted)}
          </td>
        </tr>
        <tr>
          <td style="width:190px;padding:3px 12px 3px 0;font-weight:400;color:#222222;vertical-align:top;">
            Metode Pembayaran
          </td>
          <td style="padding:3px 0;font-weight:700;color:#000000;vertical-align:top;">
            ${escapeHtml(paymentMethod)}
          </td>
        </tr>
        <tr>
          <td style="width:190px;padding:3px 12px 3px 0;font-weight:400;color:#222222;vertical-align:top;">
            No. Virtual Account
          </td>
          <td style="padding:3px 0;font-weight:400;color:#222222;vertical-align:top;">
            ${escapeHtml(virtualAccount)}
          </td>
        </tr>
      </table>
    </div>
  </div>
</body>
</html>`;

  return {
    subject,
    text,
    html,
    paymentMethod,
    virtualAccount,
  };
}

function buildMimeMessage({ from, to, subject, text, html }) {
  const boundary = `lasdo_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  const encodedSubject = `=?UTF-8?B?${Buffer.from(subject, 'utf8').toString('base64')}?=`;

  const lines = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodedSubject}`,
    `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(text, 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n'),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(html, 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n'),
    '',
    `--${boundary}--`,
    '',
  ];

  return lines.join('\r\n').replace(/\r\n\./g, '\r\n..');
}

function extractEmailAddress(fromHeader) {
  const match = String(fromHeader || '').match(/<([^>]+)>/);
  return match ? match[1].trim() : String(fromHeader || '').trim();
}

async function sendViaSmtp({ host, port, secure, user, pass, from, to, subject, text, html }) {
  return new Promise((resolve, reject) => {
    let socket = secure
      ? tls.connect({ host, port, servername: host, timeout: 7000 })
      : net.connect({ host, port, timeout: 7000 });

    let buffer = '';
    let settled = false;
    let pending = null;

    const finish = (err, info) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve(info);
    };

    const attachListeners = (sock) => {
      sock.setTimeout(7000);
      sock.on('timeout', () => finish(new Error('SMTP connection timeout')));
      sock.on('error', (err) => finish(err));
      sock.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line) continue;
          if (/^\d{3} /.test(line) && pending) {
            const code = parseInt(line.slice(0, 3), 10);
            const current = pending;
            pending = null;
            current.lines.push(line);
            current.resolve({ code, message: current.lines.join('\n') });
          } else if (/^\d{3}-/.test(line) && pending) {
            pending.lines.push(line);
          }
        }
      });
    };

    const readResponse = () =>
      new Promise((res, rej) => {
        if (settled) return rej(new Error('SMTP socket closed'));
        pending = { resolve: res, reject: rej, lines: [] };
      });

    const sendCommand = async (cmd, expectedCodes) => {
      const respPromise = readResponse();
      socket.write(`${cmd}\r\n`);
      const resp = await respPromise;
      if (!expectedCodes.includes(resp.code)) {
        throw new Error(`SMTP error on "${cmd.split(' ')[0]}": ${resp.message}`);
      }
      return resp;
    };

    attachListeners(socket);

    (async () => {
      const greeting = await readResponse();
      if (greeting.code !== 220) {
        throw new Error(`SMTP greeting failed: ${greeting.message}`);
      }

      const ehlo = await sendCommand('EHLO lasdo-futsal.local', [250]);

      if (!secure && /STARTTLS/i.test(ehlo.message)) {
        await sendCommand('STARTTLS', [220]);
        socket = await new Promise((res, rej) => {
          const tlsSock = tls.connect(
            { socket, servername: host, timeout: 7000 },
            () => res(tlsSock)
          );
          tlsSock.on('error', rej);
        });
        buffer = '';
        attachListeners(socket);
        await sendCommand('EHLO lasdo-futsal.local', [250]);
      }

      if (user && pass) {
        await sendCommand('AUTH LOGIN', [334]);
        await sendCommand(Buffer.from(user, 'utf8').toString('base64'), [334]);
        await sendCommand(Buffer.from(pass, 'utf8').toString('base64'), [235]);
      }

      const envelopeFrom = extractEmailAddress(from) || user;
      await sendCommand(`MAIL FROM:<${envelopeFrom}>`, [250]);
      await sendCommand(`RCPT TO:<${to}>`, [250, 251]);
      await sendCommand('DATA', [354]);

      const mime = buildMimeMessage({ from: from || envelopeFrom, to, subject, text, html });
      const dataRespPromise = readResponse();
      socket.write(`${mime}\r\n.\r\n`);
      const dataResp = await dataRespPromise;
      if (dataResp.code !== 250) {
        throw new Error(`SMTP DATA failed: ${dataResp.message}`);
      }

      try {
        await sendCommand('QUIT', [221, 250]);
      } catch {
        // ignore QUIT errors
      }

      finish(null, { accepted: [to], response: dataResp.message });
    })().catch((err) => finish(err));
  });
}

/**
 * Kirim email generik (dipakai semua jenis email: konfirmasi, OTP, reminder
 * pembayaran, kabar kedaluwarsa). Rantian fallback: mode test (pratinjau) →
 * Resend HTTP API → SMTP → pratinjau tanpa pengiriman.
 */
async function sendEmailMessage({ to, subject, text, html, testMode }) {
  const target = String(to || '').trim();
  const base = { to: target, subject };

  if (!target) {
    return { ...base, sent: false, status: 'no_email' };
  }

  // Jangan kirim email eksternal saat menjalankan unit/E2E test otomatis
  if (testMode || process.env.NODE_ENV === 'test') {
    return {
      ...base,
      sent: false,
      status: 'preview_only',
      reason: 'Mode test: email dirender tanpa pengiriman jaringan.',
      htmlPreview: html,
      textPreview: text,
    };
  }

  // Opsi 1: Resend HTTP API
  if (process.env.RESEND_API_KEY) {
    try {
      const from = process.env.SMTP_FROM || 'Lasdo Family Futsal <onboarding@resend.dev>';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [target], subject, html, text }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || `Resend HTTP ${res.status}`);
      }
      return {
        ...base,
        sent: true,
        status: 'sent_resend',
        messageId: data.id || null,
        htmlPreview: html,
        textPreview: text,
      };
    } catch (err) {
      console.warn('[Email Resend Warning]', err.message);
      return {
        ...base,
        sent: false,
        status: 'failed',
        reason: err.message,
        htmlPreview: html,
        textPreview: text,
      };
    }
  }

  // Opsi 2: SMTP (Gmail / Custom SMTP)
  const smtpService = (process.env.SMTP_SERVICE || '').toLowerCase();
  const smtpHost =
    process.env.SMTP_HOST || (smtpService === 'gmail' ? 'smtp.gmail.com' : '');
  const smtpUser = process.env.SMTP_USER || '';
  const smtpPass = process.env.SMTP_PASS || '';

  if (smtpHost && smtpUser && smtpPass) {
    const port = parseInt(process.env.SMTP_PORT || '465', 10);
    const secure =
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE === 'true'
        : port === 465;
    const from = process.env.SMTP_FROM || `Lasdo Family Futsal <${smtpUser}>`;

    try {
      const info = await sendViaSmtp({
        host: smtpHost,
        port,
        secure,
        user: smtpUser,
        pass: smtpPass,
        from,
        to: target,
        subject,
        text,
        html,
      });
      return {
        ...base,
        sent: true,
        status: 'sent_smtp',
        response: info.response,
        htmlPreview: html,
        textPreview: text,
      };
    } catch (err) {
      console.warn('[Email SMTP Warning]', err.message);
      return {
        ...base,
        sent: false,
        status: 'failed',
        reason: err.message,
        htmlPreview: html,
        textPreview: text,
      };
    }
  }

  // Fallback jika belum ada konfigurasi SMTP/Resend di .env
  return {
    ...base,
    sent: false,
    status: 'preview_only',
    reason: 'Konfigurasi SMTP/Resend belum diisi di .env (pratinjau email tersedia).',
    htmlPreview: html,
    textPreview: text,
  };
}

/** Sisa waktu bayar "mm:ss" untuk reminder. */
function formatCountdown(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function bookingSlotLabel(booking) {
  const start = String(booking.start_hour ?? '').padStart(2, '0');
  const end = String(booking.end_hour ?? '').padStart(2, '0');
  const service = booking.service_type === 'futsal' ? 'Futsal' : 'Gedung Serbaguna';
  return { start, end, service };
}

function simpleEmailTemplate({ title, intro, lines, footerNote }) {
  const rows = lines
    .map(
      ([label, value]) => `
        <tr>
          <td style="width:190px;padding:3px 12px 3px 0;font-weight:700;color:#000000;vertical-align:top;">
            ${escapeHtml(label)}
          </td>
          <td style="padding:3px 0;font-weight:400;color:#222222;vertical-align:top;">
            ${escapeHtml(value)}
          </td>
        </tr>`
    )
    .join('');

  const text = [
    title,
    '',
    intro,
    '',
    ...lines.map(([label, value]) => `${label}: ${value}`),
    '',
    'Salam,',
    BUSINESS_INFO.name,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#222222;">
  <div style="max-width:680px;margin:0 auto;padding:28px 24px;background-color:#ffffff;">
    <h1 style="margin:0 0 18px 0;font-size:21px;line-height:1.3;font-weight:700;color:#222222;">
      ${escapeHtml(title)}
    </h1>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:1.5;color:#333333;">
      ${escapeHtml(intro)}
    </p>
    <div style="background-color:#ffffff;border:1px solid #e5e5e5;border-radius:14px;box-shadow:0 1px 4px rgba(0,0,0,0.06);padding:16px 20px;">
      <table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px;line-height:1.55;">
        ${rows}
      </table>
    </div>
    ${
      footerNote
        ? `<p style="margin:16px 0 0 0;font-size:13px;line-height:1.5;color:#555555;">${escapeHtml(
            footerNote
          )}</p>`
        : ''
    }
  </div>
</body>
</html>`;

  return { subject: title, text, html };
}

/** Reminder: sisa waktu bayar tinggal sedikit (dikirim saat pesanan mendekati hangus). */
function buildPaymentReminderEmail(booking, remainingMs) {
  const { start, end, service } = bookingSlotLabel(booking);
  const left = formatCountdown(remainingMs);
  const totalFormatted = formatRupiah(booking.total_price);
  const paymentMethod =
    booking.payment_method === 'Transfer Bank' ? 'Transfer Bank' : 'QRIS';

  return simpleEmailTemplate({
    title: `Segera Selesaikan Pembayaran - ${booking.booking_code || '-'}`,
    intro: `Halo ${booking.customer_name || 'Pelanggan'}, pesanan kamu di ${
      BUSINESS_INFO.name
    } belum dibayar. Sisa waktu pembayaran hanya ${left} lagi. Setelah waktu habis, slot jam akan otomatis dibuka kembali untuk pelanggan lain.`,
    lines: [
      ['Kode Booking', booking.booking_code || '-'],
      ['Layanan', service],
      ['Tanggal', booking.date || '-'],
      ['Jam', `${start}:00 - ${end}:00`],
      ['Total Bayar', totalFormatted],
      ['Metode Pembayaran', paymentMethod],
      ['Sisa Waktu Bayar', left],
    ],
    footerNote:
      'Segera lakukan pembayaran melalui kode QRIS atau transfer bank yang tertera pada halaman pesanan kamu.',
  });
}

/** Kabar hangus: waktu bayar habis, slot jam dibebaskan. */
function buildPaymentExpiredEmail(booking) {
  const { start, end, service } = bookingSlotLabel(booking);
  const totalFormatted = formatRupiah(booking.total_price);

  return simpleEmailTemplate({
    title: `Pesanan Kedaluwarsa - ${booking.booking_code || '-'}`,
    intro: `Halo ${
      booking.customer_name || 'Pelanggan'
    }, waktu pembayaran untuk pesanan kamu di ${
      BUSINESS_INFO.name
    } sudah habis, sehingga pesanan dibatalkan otomatis dan slot jam dibuka kembali untuk pelanggan lain.`,
    lines: [
      ['Kode Booking', booking.booking_code || '-'],
      ['Layanan', service],
      ['Tanggal', booking.date || '-'],
      ['Jam', `${start}:00 - ${end}:00`],
      ['Total Bayar', totalFormatted],
      ['Status', 'Kedaluwarsa - slot bebas dipesan ulang'],
    ],
    footerNote:
      'Kamu bisa melakukan pemesanan ulang kapan saja melalui halaman utama selama slot jam masih tersedia.',
  });
}

async function sendBookingConfirmationEmail(booking) {
  const emailContent = buildBookingConfirmationEmail(booking);
  return sendEmailMessage({
    to: booking.customer_email,
    subject: emailContent.subject,
    text: emailContent.text,
    html: emailContent.html,
  });
}

async function sendPaymentReminderEmail(booking, remainingMs) {
  const emailContent = buildPaymentReminderEmail(booking, remainingMs);
  return sendEmailMessage({
    to: booking.customer_email,
    subject: emailContent.subject,
    text: emailContent.text,
    html: emailContent.html,
  });
}

async function sendPaymentExpiredEmail(booking) {
  const emailContent = buildPaymentExpiredEmail(booking);
  return sendEmailMessage({
    to: booking.customer_email,
    subject: emailContent.subject,
    text: emailContent.text,
    html: emailContent.html,
  });
}


function buildOtpEmail(email, code) {
  const subject = `Kode Verifikasi Lasdo - ${code}`;

  const text = [
    'Kode Verifikasi Masuk Lasdo',
    '',
    `Halo ${email},`,
    '',
    `Kode OTP kamu: ${code}`,
    '',
    `Kode berlaku 10 menit. Jangan bagikan kode ini ke siapa pun, termasuk yang mengaku tim Lasdo.`,
    '',
    'Jika kamu tidak meminta kode ini, abaikan email ini.',
    '',
    'Salam,',
    'Lasdo Family Futsal',
  ].join('\n');

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;">
      <h2 style="color:#006115;margin:0 0 4px;">Kode Verifikasi Masuk Lasdo</h2>
      <p style="color:#475569;font-size:13px;margin:0 0 16px;">Halo ${email}, masukkan kode ini untuk melanjutkan:</p>
      <div style="background:#e7f7ec;border-radius:12px;padding:18px;text-align:center;margin:0 0 16px;">
        <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#006115;">${code}</span>
      </div>
      <p style="color:#475569;font-size:12px;margin:0 0 8px;">Kode berlaku <strong>10 menit</strong>. Jangan bagikan kode ini ke siapa pun.</p>
      <p style="color:#94a3b8;font-size:11px;">Jika kamu tidak meminta kode ini, abaikan email ini.</p>
      <p style="color:#94a3b8;font-size:11px;margin-top:16px;">Lasdo Family Futsal · Jam operasional 06:00-24:00 WIB</p>
    </div>
  `;

  return { subject, text, html };
}

async function sendOtpEmail(email, code) {
  const emailContent = buildOtpEmail(email, code);
  return sendEmailMessage({
    to: email,
    subject: emailContent.subject,
    text: emailContent.text,
    html: emailContent.html,
  });
}

module.exports = {
  buildBookingConfirmationEmail,
  sendBookingConfirmationEmail,
  buildPaymentReminderEmail,
  sendPaymentReminderEmail,
  buildPaymentExpiredEmail,
  sendPaymentExpiredEmail,
  buildOtpEmail,
  sendOtpEmail,
};
