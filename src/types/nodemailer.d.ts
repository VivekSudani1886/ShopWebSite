declare module 'nodemailer' {
  export interface Transporter {
    sendMail(mailOptions: {
      from: string;
      to: string;
      subject: string;
      text?: string;
      html?: string;
      attachments?: Array<{
        filename: string;
        content: string | Buffer;
        contentType?: string;
      }>;
    }): Promise<unknown>;
  }

  export function createTransport(options: {
    host: string;
    port: number;
    secure: boolean;
    auth: {
      user: string;
      pass: string;
    };
  }): Transporter;

  const nodemailerDefault: {
    createTransport: typeof createTransport;
  };
  export default nodemailerDefault;
}

