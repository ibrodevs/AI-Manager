import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { GoogleMfaForm } from "@/components/auth/google-mfa-form";
import { GOOGLE_MFA_COOKIE, googleMfaFlow } from "@/lib/django-google-flow";
import { isDjango } from "@/lib/env";

export default async function GoogleMfaPage() {
  if (!isDjango) notFound();
  const flow = googleMfaFlow((await cookies()).get(GOOGLE_MFA_COOKIE)?.value);
  if (!flow) redirect("/login?error=google");
  return <GoogleMfaForm setupSecret={flow.setupSecret} next={flow.next} />;
}
