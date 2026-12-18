export { sendMail, outbox } from "./fakeMailer";
export type { Mail, MailKind } from "./fakeMailer";
export { confirmationEmail, reminderEmail, refundEmail } from "./templates";
export { sendDueReminders } from "./reminders";
