
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

type PasswordResetEmailProps = {
  resetUrl: string;
  userName?: string;
};

export default function PasswordResetEmail({
  resetUrl,
  userName,
}: PasswordResetEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Reset your CUK Store password</Preview>

      <Body
        style={{
          backgroundColor: "#f4f4f5",
          fontFamily: "Arial, sans-serif",
          margin: 0,
          padding: 0,
        }}
      >
        <Container
          style={{
            backgroundColor: "#ffffff",
            margin: "40px auto",
            padding: "40px",
            borderRadius: "12px",
            maxWidth: "600px",
          }}
        >
          <Heading
            style={{
              textAlign: "center",
              color: "#2563eb",
              fontSize: "28px",
              marginBottom: "30px",
            }}
          >
            CUK Store
          </Heading>

          <Text style={{ fontSize: "16px", color: "#111827" }}>
            Hello{userName ? ` ${userName}` : ""},
          </Text>

          <Text
            style={{
              fontSize: "15px",
              lineHeight: "1.6",
              color: "#374151",
            }}
          >
            We received a request to reset your CUK Store
            account password. Click the button below to
            choose a new password.
          </Text>

          <Section
            style={{
              textAlign: "center",
              margin: "32px 0",
            }}
          >
            <Button
              href={resetUrl}
              style={{
                backgroundColor: "#2563eb",
                color: "#ffffff",
                padding: "14px 28px",
                borderRadius: "8px",
                textDecoration: "none",
                fontSize: "15px",
                fontWeight: "600",
              }}
            >
              Reset My Password
            </Button>
          </Section>

          <Text
            style={{
              fontSize: "14px",
              color: "#666666",
              lineHeight: "1.6",
            }}
          >
            This password reset link expires in 1 hour
            and can only be used once.
          </Text>

          <Hr
            style={{
              borderColor: "#e5e7eb",
              margin: "30px 0",
            }}
          />

          <Text
            style={{
              fontSize: "14px",
              color: "#666666",
              lineHeight: "1.6",
            }}
          >
            If you didn't request a password reset,
            you can safely ignore this email.
            Your password will remain unchanged.
          </Text>

          <Text
            style={{
              fontSize: "12px",
              color: "#999999",
              textAlign: "center",
              marginTop: "30px",
            }}
          >
            © {new Date().getFullYear()} CUK Store
            <br />
            Campus Marketplace
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
