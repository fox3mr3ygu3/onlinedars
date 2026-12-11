import { redirect } from 'next/navigation';

/** There is no public sign-up (an admin creates accounts); old links land on the login page. */
export default function RegisterPage() {
  redirect('/login');
}
