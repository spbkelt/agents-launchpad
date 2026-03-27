"use client";

import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { api, setToken } from "@/lib/api";
import { getUserFacingErrorMessage } from "@/lib/errors";
import {
  loginFormSchema,
  registerFormSchema,
  type AuthFormValues,
} from "@/lib/auth-schemas";
import { getSafeInternalRedirectPath } from "@/lib/navigation";

function LoginSkeleton() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-claw-500 border-t-transparent" />
    </div>
  );
}

function LoginFields({
  isRegister,
  redirectTo,
}: {
  isRegister: boolean;
  redirectTo: string;
}) {
  const router = useRouter();
  const [formError, setFormError] = useState("");

  const form = useForm<AuthFormValues>({
    resolver: zodResolver(isRegister ? registerFormSchema : loginFormSchema),
    defaultValues: { email: "", password: "", full_name: "" },
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = form;

  const onSubmit = handleSubmit(async (data) => {
    setFormError("");
    try {
      if (isRegister) {
        await api.post("/auth/register", {
          email: data.email.trim(),
          password: data.password,
          full_name: (data.full_name ?? "").trim(),
        });
      }
      const res = await api.post<{ access_token: string }>("/auth/login", {
        email: data.email.trim(),
        password: data.password,
      });
      setToken(res.access_token);
      router.replace(redirectTo);
    } catch (err: unknown) {
      setFormError(getUserFacingErrorMessage(err));
    }
  });

  return (
    <form onSubmit={onSubmit} className="card space-y-4" noValidate>
      <h2 className="text-lg font-semibold text-zinc-200">
        {isRegister ? "Create Account" : "Sign In"}
      </h2>

      {formError ? (
        <div
          className="rounded-lg bg-red-500/10 border border-red-500/20 px-3 py-2 text-sm text-red-400"
          role="alert"
        >
          {formError}
        </div>
      ) : null}

      {isRegister ? (
        <div>
          <label className="label" htmlFor="fullName">
            Full Name
          </label>
          <input
            id="fullName"
            type="text"
            className="input"
            placeholder="Jane Founder"
            autoComplete="name"
            aria-invalid={!!errors.full_name}
            aria-describedby={errors.full_name ? "fullName-error" : undefined}
            {...register("full_name")}
          />
          {errors.full_name ? (
            <p id="fullName-error" className="mt-1 text-xs text-red-400">
              {errors.full_name.message}
            </p>
          ) : null}
        </div>
      ) : null}

      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          type="email"
          className="input"
          placeholder="you@company.com"
          autoComplete="email"
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "email-error" : undefined}
          {...register("email")}
        />
        {errors.email ? (
          <p id="email-error" className="mt-1 text-xs text-red-400">
            {errors.email.message}
          </p>
        ) : null}
      </div>

      <div>
        <label className="label" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          type="password"
          className="input"
          placeholder="••••••••"
          autoComplete={isRegister ? "new-password" : "current-password"}
          aria-invalid={!!errors.password}
          aria-describedby={errors.password ? "password-error" : undefined}
          {...register("password")}
        />
        {errors.password ? (
          <p id="password-error" className="mt-1 text-xs text-red-400">
            {errors.password.message}
          </p>
        ) : null}
      </div>

      <button type="submit" className="btn-primary w-full" disabled={isSubmitting}>
        {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : null}
        {isRegister ? "Create Account" : "Sign In"}
      </button>
    </form>
  );
}

function LoginForm() {
  const searchParams = useSearchParams();
  const redirectTo = getSafeInternalRedirectPath(searchParams.get("from"));
  const [isRegister, setIsRegister] = useState(false);

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-claw-600 mb-4">
            <span className="text-2xl">🦀</span>
          </div>
          <h1 className="text-xl font-bold text-zinc-100">OpenClaw Launchpad</h1>
          <p className="text-sm text-zinc-500 mt-1">Deploy & manage AI agents at scale</p>
        </div>

        <LoginFields
          key={isRegister ? "register" : "login"}
          isRegister={isRegister}
          redirectTo={redirectTo}
        />

        <p className="text-center text-sm text-zinc-500 mt-4">
          {isRegister ? "Already have an account?" : "Don't have an account?"}{" "}
          <button
            type="button"
            onClick={() => setIsRegister((v) => !v)}
            className="text-claw-400 hover:text-claw-300 font-medium"
          >
            {isRegister ? "Sign in" : "Register"}
          </button>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginSkeleton />}>
      <LoginForm />
    </Suspense>
  );
}
