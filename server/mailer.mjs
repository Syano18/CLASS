import net from 'node:net';
import tls from 'node:tls';

function encodeBase64(str) {
  return Buffer.from(str, 'utf8').toString('base64');
}

function readSmtpResponse(socket) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const onData = (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/).filter(Boolean);
      const lastLine = lines[lines.length - 1];
      if (lastLine && /^\d{3} /.test(lastLine)) {
        cleanup();
        resolve({ code: Number(lastLine.slice(0, 3)), text: buffer.trim() });
      }
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    const onClose = () => {
      cleanup();
      reject(new Error('SMTP connection closed unexpectedly'));
    };
    const cleanup = () => {
      socket.off('data', onData);
      socket.off('error', onError);
      socket.off('close', onClose);
    };
    socket.on('data', onData);
    socket.on('error', onError);
    socket.on('close', onClose);
  });
}

async function sendCommand(socket, command, expectedCodes) {
  if (command !== null) {
    socket.write(`${command}\r\n`);
  }
  const resp = await readSmtpResponse(socket);
  if (!expectedCodes.includes(resp.code)) {
    throw new Error(`SMTP error (${resp.code}): ${resp.text}`);
  }
  return resp;
}

export function isSmtpConfigured() {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      !process.env.SMTP_USER.includes('your-email@') &&
      !process.env.SMTP_PASS.includes('your-app-password')
  );
}

export async function sendMail({ to, subject, text, html }) {
  if (!isSmtpConfigured()) {
    return {
      sent: false,
      reason: 'SMTP not configured in .env (set SMTP_HOST, SMTP_USER, SMTP_PASS)',
    };
  }

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;
  const useImplicitTls = port === 465;

  let socket = useImplicitTls
    ? tls.connect({ host, port, servername: host })
    : net.connect({ host, port });

  socket.setTimeout(15000);

  try {
    // 1. Wait for server greeting
    await sendCommand(socket, null, [220]);

    // 2. EHLO
    await sendCommand(socket, `EHLO class.local`, [250]);

    // 3. Upgrade via STARTTLS if using port 587
    if (!useImplicitTls) {
      await sendCommand(socket, 'STARTTLS', [220]);
      socket = tls.connect({ socket, servername: host });
      socket.setTimeout(15000);
      await sendCommand(socket, `EHLO class.local`, [250]);
    }

    // 4. AUTH LOGIN
    await sendCommand(socket, 'AUTH LOGIN', [334]);
    await sendCommand(socket, encodeBase64(user), [334]);
    await sendCommand(socket, encodeBase64(pass), [235]);

    // 5. Envelope
    const fromAddr = from.match(/<([^>]+)>/)?.[1] || from;
    await sendCommand(socket, `MAIL FROM:<${fromAddr}>`, [250]);
    await sendCommand(socket, `RCPT TO:<${to}>`, [250, 251]);

    // 6. Message body
    await sendCommand(socket, 'DATA', [354]);
    const boundary = `class_boundary_${Date.now()}`;
    const messageLines = [
      `From: ${from}`,
      `To: ${to}`,
      `Subject: ${subject}`,
      `MIME-Version: 1.0`,
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      ``,
      `--${boundary}`,
      `Content-Type: text/plain; charset="UTF-8"`,
      ``,
      text,
      ``,
      `--${boundary}`,
      `Content-Type: text/html; charset="UTF-8"`,
      ``,
      html || text.replace(/\n/g, '<br/>'),
      ``,
      `--${boundary}--`,
      `.`,
    ].join('\r\n');

    await sendCommand(socket, messageLines, [250]);
    await sendCommand(socket, 'QUIT', [221]).catch(() => {});
    socket.end();
    return { sent: true };
  } catch (err) {
    socket.destroy();
    return {
      sent: false,
      reason: err instanceof Error ? err.message : 'SMTP delivery failed',
    };
  }
}

function buildModernEmailHtml({
  badgeText,
  badgeBg,
  badgeColor,
  heading,
  greetingName,
  introHtml,
  usernameLabel,
  username,
  passwordLabel,
  tempPassword,
  securityTitle,
  securityMessage,
}) {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Inter,Arial,sans-serif;color:#0F172A;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F1F5F9;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 10px 25px rgba(15,23,42,0.06);">
            <!-- Brand Header -->
            <tr>
              <td style="background:linear-gradient(135deg,#0B1220 0%,#162442 100%);padding:28px 32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr>
                    <td>
                      <div style="font-size:20px;font-weight:800;letter-spacing:2px;color:#FFFFFF;">C.L.A.S.S.</div>
                      <div style="font-size:12px;color:#94A3B8;margin-top:4px;">Centralized Lock and Access Scheduling System</div>
                    </td>
                    <td align="right" valign="middle">
                      <span style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:${badgeBg};color:${badgeColor};font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;">
                        ${badgeText}
                      </span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Main Body -->
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#0F172A;">${heading}</h1>
                <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#475569;">
                  Hello <strong style="color:#0F172A;">${greetingName}</strong>, ${introHtml}
                </p>

                <!-- Credentials Card -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;margin-bottom:22px;">
                  <tr>
                    <td style="padding:16px 20px;border-bottom:1px solid #E2E8F0;">
                      <div style="font-size:10px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#64748B;margin-bottom:6px;">
                        ${usernameLabel}
                      </div>
                      <div style="font-family:'JetBrains Mono',Consolas,'Courier New',monospace;font-size:15px;font-weight:700;color:#0F172A;">
                        ${username}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:16px 20px;">
                      <div style="font-size:10px;font-weight:700;letter-spacing:0.9px;text-transform:uppercase;color:#64748B;margin-bottom:6px;">
                        ${passwordLabel}
                      </div>
                      <div style="display:inline-block;padding:6px 12px;border-radius:8px;background-color:#EFF6FF;border:1px solid #BFDBFE;font-family:'JetBrains Mono',Consolas,'Courier New',monospace;font-size:16px;font-weight:700;letter-spacing:1px;color:#1D4ED8;">
                        ${tempPassword}
                      </div>
                    </td>
                  </tr>
                </table>

                <!-- Security Notice -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:12px;margin-bottom:24px;">
                  <tr>
                    <td style="padding:14px 16px;">
                      <div style="font-size:12px;font-weight:700;color:#92400E;margin-bottom:4px;">
                        &#128274; ${securityTitle}
                      </div>
                      <div style="font-size:12.5px;line-height:1.55;color:#78350F;">
                        ${securityMessage}
                      </div>
                    </td>
                  </tr>
                </table>

                <!-- Quick Steps -->
                <div style="font-size:11px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:#94A3B8;margin-bottom:10px;">
                  Next Steps
                </div>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;color:#475569;line-height:1.6;">
                  <tr>
                    <td style="padding:3px 0;"><strong style="color:#2563EB;">1.</strong> Open the C.L.A.S.S. Web Portal login page.</td>
                  </tr>
                  <tr>
                    <td style="padding:3px 0;"><strong style="color:#2563EB;">2.</strong> Sign in using the temporary credentials above.</td>
                  </tr>
                  <tr>
                    <td style="padding:3px 0;"><strong style="color:#2563EB;">3.</strong> Follow the on-screen prompt to set your permanent credentials.</td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="background-color:#F8FAFC;border-top:1px solid #E2E8F0;padding:18px 32px;text-align:center;">
                <div style="font-size:12px;font-weight:600;color:#64748B;">
                  C.L.A.S.S. &middot; Smart Classroom Management
                </div>
                <div style="font-size:11.5px;color:#94A3B8;margin-top:4px;">
                  This is an automated system message. <strong style="color:#64748B;">Please do not reply to this email.</strong>
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendFacultyCredentialsEmail({ fullName, email, username, tempPassword, role = 'Faculty' }) {
  const subject = `C.L.A.S.S. Portal — Your Temporary ${role} Login Credentials`;
  const text = [
    `Hello ${fullName},`,
    ``,
    `Your ${role} portal account for C.L.A.S.S. (Centralized Lock and Access Scheduling System) has been created.`,
    ``,
    `Temporary Username: ${username}`,
    `Temporary Password: ${tempPassword}`,
    ``,
    `For your security, you will be required to set your own username and new password immediately when you log in for the first time.`,
    ``,
    `— C.L.A.S.S. Administrator`,
    ``,
    `Note: This is an automated message. Please do not reply to this email.`,
  ].join('\n');

  const html = buildModernEmailHtml({
    badgeText: `${role} Account`,
    badgeBg: 'rgba(37, 99, 235, 0.25)',
    badgeColor: '#93C5FD',
    heading: 'Welcome to the C.L.A.S.S. Portal',
    greetingName: fullName,
    introHtml: `your <strong style="color:#0F172A;">${role}</strong> account has been created. Use the temporary credentials below to sign in for the first time.`,
    usernameLabel: 'Temporary Username',
    username,
    passwordLabel: 'Temporary Password',
    tempPassword,
    securityTitle: 'First-Time Login Setup Required',
    securityMessage:
      'For your security, you will be required to set your own permanent username and a new password immediately after signing in.',
  });

  return sendMail({ to: email, subject, text, html });
}

export async function sendPasswordResetEmail({ fullName, email, username, tempPassword }) {
  const subject = 'C.L.A.S.S. Portal — Your Password Has Been Reset';
  const text = [
    `Hello ${fullName},`,
    ``,
    `An administrator has reset your password for the C.L.A.S.S. Portal.`,
    ``,
    `Username: ${username}`,
    `Temporary Password: ${tempPassword}`,
    ``,
    `For your security, you will be required to set a new password immediately when you log in.`,
    ``,
    `— C.L.A.S.S. Administrator`,
    ``,
    `Note: This is an automated message. Please do not reply to this email.`,
  ].join('\n');

  const html = buildModernEmailHtml({
    badgeText: 'Password Reset',
    badgeBg: 'rgba(245, 158, 11, 0.22)',
    badgeColor: '#FCD34D',
    heading: 'Your Password Has Been Reset',
    greetingName: fullName,
    introHtml:
      'an administrator has reset your C.L.A.S.S. Portal password. Use the temporary password below to regain access to your account.',
    usernameLabel: 'Account Username',
    username,
    passwordLabel: 'New Temporary Password',
    tempPassword,
    securityTitle: 'Action Required on Next Sign-In',
    securityMessage:
      'For your security, you will be prompted to replace this temporary password immediately when you sign in. If you did not request this reset, contact your administrator.',
  });

  return sendMail({ to: email, subject, text, html });
}
