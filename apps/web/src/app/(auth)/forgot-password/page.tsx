import { redirect } from 'next/navigation';

/**
 * There is no SMS password reset: a student who forgot the password asks an admin, who sets a
 * new one. Old links land on that request page.
 */
export default function ForgotPasswordPage() {
  redirect('/password-help');
}
