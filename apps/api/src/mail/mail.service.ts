import { mkdir, writeFile } from 'node:fs/promises';
import { Injectable, Logger } from '@nestjs/common';
import { type Transporter, createTransport } from 'nodemailer';
import { env } from '../config/env.js';

export interface Mail { to: string; subject: string; text: string }

/** Sends email over SMTP. Without SMTP_URL it runs in mock mode: the email goes to the log and to .outbox. */
@Injectable()
export class MailService {
  private readonly log = new Logger('Mail');
  private readonly transport: Transporter | null = env.mail.smtpUrl ? createTransport(env.mail.smtpUrl) : null;
  readonly isMock = !this.transport;

  async send(mail: Mail) {
    if (this.transport) {
      await this.transport.sendMail({ from: env.mail.from, ...mail });
      return;
    }
    await mkdir('.outbox', { recursive: true });
    const file = `.outbox/${Date.now()}-${mail.to.replace(/[^a-z0-9@.-]/gi, '_')}.txt`;
    await writeFile(file, `To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`);
    if (env.logLevel !== 'silent') this.log.log(`[mock email] "${mail.subject}" to ${mail.to}, saved in ${file}`);
  }
}
