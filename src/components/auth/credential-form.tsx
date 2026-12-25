"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { AuthFormState } from "@/app/actions/auth";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type CredentialFormProps = {
  action: (
    state: AuthFormState | undefined,
    formData: FormData,
  ) => Promise<AuthFormState | undefined>;
  title: string;
  description: string;
  submitLabel: string;
  pendingLabel: string;
  passwordAutoComplete: "current-password" | "new-password";
  passwordHint?: string;
  alternative: { text: string; linkLabel: string; href: string };
};

export function CredentialForm({
  action,
  title,
  description,
  submitLabel,
  pendingLabel,
  passwordAutoComplete,
  passwordHint,
  alternative,
}: CredentialFormProps) {
  const [state, formAction, pending] = useActionState<AuthFormState | undefined, FormData>(
    action,
    undefined,
  );
  const passwordDescribedBy = state?.errors?.password
    ? "password-error"
    : passwordHint
      ? "password-hint"
      : undefined;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">
          <h1>{title}</h1>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} noValidate className="flex flex-col gap-4">
          {state?.message ? (
            <Alert variant="destructive">
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-2">
            <Label htmlFor="email">邮箱</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              aria-invalid={state?.errors?.email ? true : undefined}
              aria-describedby={state?.errors?.email ? "email-error" : undefined}
            />
            {state?.errors?.email ? (
              <p id="email-error" className="text-sm text-destructive">
                {state.errors.email}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="password">密码</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete={passwordAutoComplete}
              aria-invalid={state?.errors?.password ? true : undefined}
              aria-describedby={passwordDescribedBy}
            />
            {state?.errors?.password ? (
              <p id="password-error" className="text-sm text-destructive">
                {state.errors.password}
              </p>
            ) : passwordHint ? (
              <p id="password-hint" className="text-xs text-muted-foreground">
                {passwordHint}
              </p>
            ) : null}
          </div>

          <Button type="submit" disabled={pending} className="h-9 w-full">
            {pending ? pendingLabel : submitLabel}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            {alternative.text}{" "}
            <Link
              href={alternative.href}
              className="font-medium text-foreground underline underline-offset-4"
            >
              {alternative.linkLabel}
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
