import Link from "next/link";

export function PasswordRecovery() {
  return (
    <>
      <h1>Password recovery is disabled.</h1>
      <p>Use your usual sign-in provider or contact the site administrators.</p>
      <Link href="/admin/login">Back to login</Link>
    </>
  );
}
