import { Suspense } from "react";
import { commonAuthenticatorNames } from "@better-auth/passkey";
import { AccountSecurityTabs } from "@/app/admin/(dashboard)/account/security/components/AccountSecurityTabs";
import { getEnabledSocialProviders } from "@/lib/auth/providers.server";
import LoadingState from "@/components/LoadingState";

const authenticatorNames = new Map(Object.entries(commonAuthenticatorNames));

export default function AccountSecurityPage() {
  const socialProviders = getEnabledSocialProviders();

  return (
    <div className="w-full mx-auto lg:w-[60%]">
      <Suspense fallback={<LoadingState variant="region" />}>
        <AccountSecurityTabs
          socialProviders={socialProviders}
          authenticatorNames={authenticatorNames}
        />
      </Suspense>
    </div>
  );
}
