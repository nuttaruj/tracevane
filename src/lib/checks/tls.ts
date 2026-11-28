import tls from "node:tls";
import type { TlsResult } from "../types";

export async function checkTlsCertificate(
  targetUrl: string,
  timeoutMs = 6000
): Promise<TlsResult> {
  const url = new URL(targetUrl);
  if (url.protocol !== "https:") {
    return {
      checked: false,
      valid: false,
      protocol: null,
      subject: null,
      issuer: null,
      validFrom: null,
      validTo: null,
      daysRemaining: null,
      error: "Target uses HTTP (not HTTPS)",
    };
  }

  const port = url.port ? Number.parseInt(url.port, 10) : 443;
  const host = url.hostname;

  return new Promise<TlsResult>((resolve) => {
    let settled = false;
    const finish = (result: TlsResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const socket = tls.connect(
      {
        host,
        port,
        servername: host,
        rejectUnauthorized: false,
      },
      () => {
        try {
          const cert = socket.getPeerCertificate();
          const protocol = socket.getProtocol() ?? null;
          const authorized = socket.authorized;
          const authError = socket.authorizationError
            ? String(socket.authorizationError)
            : null;

          if (!cert || !cert.valid_to) {
            socket.end();
            finish({
              checked: true,
              valid: false,
              protocol,
              subject: null,
              issuer: null,
              validFrom: null,
              validTo: null,
              daysRemaining: null,
              error: "No peer certificate returned",
            });
            return;
          }

          const validFrom = new Date(cert.valid_from);
          const validTo = new Date(cert.valid_to);
          const daysRemaining = Math.floor(
            (validTo.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
          );

          socket.end();
          finish({
            checked: true,
            valid: authorized && daysRemaining > 0,
            protocol,
            subject: cert.subject?.CN
              ? Array.isArray(cert.subject.CN)
                ? cert.subject.CN[0]
                : cert.subject.CN
              : null,
            issuer: cert.issuer?.O
              ? Array.isArray(cert.issuer.O)
                ? cert.issuer.O[0]
                : cert.issuer.O
              : cert.issuer?.CN
                ? Array.isArray(cert.issuer.CN)
                  ? cert.issuer.CN[0]
                  : cert.issuer.CN
                : null,
            validFrom: validFrom.toISOString(),
            validTo: validTo.toISOString(),
            daysRemaining,
            error: authorized ? null : authError,
          });
        } catch (err) {
          socket.destroy();
          finish({
            checked: true,
            valid: false,
            protocol: null,
            subject: null,
            issuer: null,
            validFrom: null,
            validTo: null,
            daysRemaining: null,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    );

    socket.setTimeout(timeoutMs, () => {
      socket.destroy();
      finish({
        checked: true,
        valid: false,
        protocol: null,
        subject: null,
        issuer: null,
        validFrom: null,
        validTo: null,
        daysRemaining: null,
        error: `TLS handshake timed out after ${timeoutMs}ms`,
      });
    });

    socket.on("error", (err) => {
      finish({
        checked: true,
        valid: false,
        protocol: null,
        subject: null,
        issuer: null,
        validFrom: null,
        validTo: null,
        daysRemaining: null,
        error: err.message,
      });
    });
  });
}
