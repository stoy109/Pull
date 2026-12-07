"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { allowAuthAttempt, RATE_LIMITED_MESSAGE } from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";

export type AuthActionState = {
  status: "idle" | "error" | "success";
  message: string;
};

function readFormString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Passwords are used exactly as typed: trimming would silently change them. */
function readPassword(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** bcrypt, which Supabase Auth uses, ignores everything after 72 bytes. */
const MAX_PASSWORD_BYTES = 72;

function passwordProblem(password: string) {
  if (password.length < 8) return "Kata sandi minimal 8 karakter.";
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) return "Kata sandi maksimal 72 karakter.";
  return null;
}

const rateLimited: AuthActionState = { status: "error", message: RATE_LIMITED_MESSAGE };

function authMessage(message?: string) {
  if (!message) {
    return "Terjadi kesalahan. Silakan coba lagi.";
  }

  const normalized = message.toLowerCase();

  if (normalized.includes("invalid login credentials")) {
    return "Email atau kata sandi belum sesuai.";
  }

  if (normalized.includes("email not confirmed")) {
    return "Email belum diverifikasi. Silakan cek kotak masuk Anda.";
  }

  if (normalized.includes("already registered") || normalized.includes("already exists")) {
    return "Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.";
  }

  if (normalized.includes("rate limit") || normalized.includes("too many requests")) {
    return RATE_LIMITED_MESSAGE;
  }

  if (normalized.includes("password") && (normalized.includes("weak") || normalized.includes("at least"))) {
    return "Kata sandi terlalu lemah. Gunakan minimal 8 karakter.";
  }

  // Provider and configuration errors stay in the server log; users get a
  // generic message instead of internal details.
  console.error("auth provider error", message);
  return "Terjadi kesalahan. Silakan coba lagi.";
}

function normalizeSiteUrl(value: string | undefined) {
  const trimmed = value?.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
}

async function getSiteUrl() {
  // Prefer an explicitly configured origin: Host headers are attacker-controlled,
  // so they must not decide where auth e-mail links point.
  const configuredSiteUrl =
    normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL) ??
    normalizeSiteUrl(process.env.SITE_URL);

  if (configuredSiteUrl) return configuredSiteUrl;

  const headersList = await headers();
  const rawHost =
    headersList.get("x-forwarded-host") ??
    headersList.get("host") ??
    "localhost:3000";
  const host = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost) ? rawHost : "localhost:3000";
  const forwardedProtocol = headersList.get("x-forwarded-proto");
  const protocol =
    forwardedProtocol === "http" || forwardedProtocol === "https"
      ? forwardedProtocol
      : host.includes("localhost") || host.startsWith("127.0.0.1")
        ? "http"
        : "https";

  return `${protocol}://${host}`;
}

export async function signInAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readFormString(formData, "email");
  const password = readPassword(formData, "password");

  if (!email || !password) {
    return {
      status: "error",
      message: "Email dan kata sandi wajib diisi.",
    };
  }

  if (!(await allowAuthAttempt("sign-in", email))) return rateLimited;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return {
      status: "error",
      message: authMessage(error.message),
    };
  }

  await supabase.rpc("record_current_login");
  redirect("/auth/redirect");
}


export async function signOutAction() {
  const supabase = await createClient();
  await supabase.rpc("record_current_logout");
  await supabase.auth.signOut();
  redirect("/");
}

export async function signUpAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const fullName = readFormString(formData, "fullName").slice(0, 120);
  const email = readFormString(formData, "email");
  const password = readPassword(formData, "password");
  const agreeTerms = formData.get("agreeTerms") === "on";

  if (!fullName || !email || !password) {
    return {
      status: "error",
      message: "Nama, email, dan kata sandi wajib diisi.",
    };
  }

  if (!agreeTerms) {
    return {
      status: "error",
      message: "Anda perlu menyetujui syarat dan kebijakan privasi.",
    };
  }

  const problem = passwordProblem(password);
  if (problem) return { status: "error", message: problem };

  if (!(await allowAuthAttempt("sign-up"))) return rateLimited;

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${siteUrl}/auth/confirm?next=/onboarding`,
      data: {
        full_name: fullName,
      },
    },
  });

  if (error) {
    console.error("Supabase sign-up failed", {
      code: error.code,
      status: error.status,
      message: error.message,
    });
    return {
      status: "error",
      message: authMessage(error.message),
    };
  }

  if (data.session) redirect("/onboarding");

  redirect(`/verify-email?email=${encodeURIComponent(email)}`);
}

export async function requestPasswordResetAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readFormString(formData, "email");

  if (!email) {
    return {
      status: "error",
      message: "Email wajib diisi.",
    };
  }

  if (!(await allowAuthAttempt("password-reset", email))) return rateLimited;

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/auth/confirm?next=/reset-password`,
  });

  if (error) {
    return {
      status: "error",
      message: authMessage(error.message),
    };
  }

  redirect(`/verify-reset?email=${encodeURIComponent(email)}`);
}

export async function verifyEmailOtpAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readFormString(formData, "email");
  const token = readFormString(formData, "token");

  if (!email || token.length < 6 || token.length > 8) {
    return {
      status: "error",
      message: "Email dan kode verifikasi 6–8 digit wajib diisi.",
    };
  }

  if (!(await allowAuthAttempt("otp-verify", email))) return rateLimited;

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: "signup",
  });

  if (error) {
    return {
      status: "error",
      message: authMessage(error.message),
    };
  }

  redirect("/onboarding");
}

export async function resendEmailOtpAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readFormString(formData, "email");

  if (!email) {
    return {
      status: "error",
      message: "Email tidak ditemukan. Silakan daftar ulang.",
    };
  }

  if (!(await allowAuthAttempt("otp-resend", email))) return rateLimited;

  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    email,
    type: "signup",
  });

  if (error) {
    return {
      status: "error",
      message: authMessage(error.message),
    };
  }

  return {
    status: "success",
    message: "Kode verifikasi baru sudah dikirim.",
  };
}

export async function verifyResetOtpAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readFormString(formData, "email");
  const token = readFormString(formData, "token");

  if (!email || token.length < 6 || token.length > 8) {
    return {
      status: "error",
      message: "Email dan kode reset 6–8 digit wajib diisi.",
    };
  }

  if (!(await allowAuthAttempt("otp-verify", email))) return rateLimited;

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: "recovery",
  });

  if (error) {
    return {
      status: "error",
      message: authMessage(error.message),
    };
  }

  redirect("/reset-password");
}

export async function resendPasswordResetAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readFormString(formData, "email");

  if (!email) {
    return {
      status: "error",
      message: "Email tidak ditemukan. Silakan masukkan email ulang.",
    };
  }

  if (!(await allowAuthAttempt("password-reset", email))) return rateLimited;

  const supabase = await createClient();
  const siteUrl = await getSiteUrl();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl}/auth/confirm?next=/reset-password`,
  });

  if (error) {
    return {
      status: "error",
      message: authMessage(error.message),
    };
  }

  return {
    status: "success",
    message: "Instruksi reset kata sandi sudah dikirim ulang.",
  };
}

export async function updatePasswordAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const password = readPassword(formData, "password");
  const confirmPassword = readPassword(formData, "confirmPassword");

  const problem = passwordProblem(password);
  if (problem) return { status: "error", message: problem };

  if (password !== confirmPassword) {
    return {
      status: "error",
      message: "Konfirmasi kata sandi belum sama.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return {
      status: "error",
      message:
        "Sesi reset tidak valid atau sudah kedaluwarsa. Minta tautan reset baru.",
    };
  }

  redirect("/reset-success");
}
