
"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { resetPassword } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Loader2,
  Lock,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";

export default function ResetPasswordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");

    if (!token) {
      setErrorMessage("Invalid or missing password reset link.");
      return;
    }

    if (password.length < 8) {
      setErrorMessage("Password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const { error } = await resetPassword({
        newPassword: password,
        token,
      });

      if (error) {
        setErrorMessage(
          error.message || "Unable to reset password. Please try again."
        );
        return;
      }

      setSuccess(true);
    } catch (error) {
      console.error("Password reset failed:", error);
      setErrorMessage("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-dvh w-full items-center justify-center overflow-x-hidden bg-muted/30 px-4 py-8 sm:px-6 sm:py-12">
      <Card className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-muted/60 shadow-lg sm:shadow-xl">
        <CardHeader className="space-y-3 px-5 pt-7 text-center sm:px-8 sm:pt-9">
          <div className="mx-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 sm:h-14 sm:w-14">
            {success ? (
              <CheckCircle2 className="h-6 w-6 text-green-600 sm:h-7 sm:w-7" />
            ) : (
              <Lock className="h-6 w-6 text-primary sm:h-7 sm:w-7" />
            )}
          </div>

          <CardTitle className="text-xl font-extrabold tracking-tight sm:text-2xl">
            {success ? "Password Reset Successful" : "Reset Password"}
          </CardTitle>

          <CardDescription className="mx-auto max-w-sm text-sm leading-relaxed sm:text-base">
            {success
              ? "Your password has been updated successfully."
              : "Enter your new password below."}
          </CardDescription>
        </CardHeader>

        {!success && (
          <form onSubmit={handleSubmit} className="w-full">
            <CardContent className="space-y-5 px-5 pt-6 sm:px-8">
              <div className="grid gap-2">
                <Label htmlFor="password">New Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Enter new password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  disabled={loading}
                  autoComplete="new-password"
                  className="h-11 w-full rounded-xl sm:h-12"
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="confirmPassword">
                  Confirm New Password
                </Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder="Confirm new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                  disabled={loading}
                  autoComplete="new-password"
                  className="h-11 w-full rounded-xl sm:h-12"
                />
              </div>

              {errorMessage && (
                <p
                  role="alert"
                  className="break-words rounded-lg bg-red-50 px-3 py-2.5 text-sm leading-relaxed text-red-600"
                >
                  {errorMessage}
                </p>
              )}
            </CardContent>

            <CardFooter className="flex flex-col gap-5 px-5 pb-7 pt-5 sm:px-8 sm:pb-9">
              <Button
                type="submit"
                className="h-11 w-full rounded-xl text-sm font-semibold sm:h-12 sm:text-base"
                size="lg"
                disabled={loading || !token}
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Resetting Password...
                  </>
                ) : (
                  "Reset Password"
                )}
              </Button>

              <Link
                href="/sign-in"
                className="inline-flex min-h-10 items-center justify-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                Back to Sign In
              </Link>
            </CardFooter>
          </form>
        )}

        {success && (
          <CardFooter className="px-5 pb-7 pt-6 sm:px-8 sm:pb-9">
            <Button
              className="h-11 w-full rounded-xl text-sm font-semibold sm:h-12 sm:text-base"
              size="lg"
              onClick={() => router.replace("/sign-in")}
            >
              Go to Sign In
            </Button>
          </CardFooter>
        )}
      </Card>
    </main>
  );
}
