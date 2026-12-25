"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction, type AuthFormState } from "@/app/actions/auth";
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

export function LoginForm() {
  const [state, action, pending] = useActionState<AuthFormState | undefined, FormData>(
    loginAction,
    undefined,
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">
          <h1>登录创作工作台</h1>
        </CardTitle>
        <CardDescription>一份母稿，适配小红书、公众号、抖音、视频号。</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} noValidate className="flex flex-col gap-4">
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
              autoComplete="current-password"
              aria-invalid={state?.errors?.password ? true : undefined}
              aria-describedby={state?.errors?.password ? "password-error" : undefined}
            />
            {state?.errors?.password ? (
              <p id="password-error" className="text-sm text-destructive">
                {state.errors.password}
              </p>
            ) : null}
          </div>

          <Button type="submit" disabled={pending} className="h-9 w-full">
            {pending ? "登录中…" : "登录"}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            还没有账号？{" "}
            <Link href="/register" className="font-medium text-foreground underline underline-offset-4">
              去注册
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
