export class BaridService {
  constructor(private readonly apiKey: string) {}

  async sendVerification(email: string, link: string): Promise<void> {
    const response = await fetch(process.env.EMAIL_SERVICE ?? "https://api.barid.app/email/send", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": this.apiKey },
      body: JSON.stringify({
        template_type: "WELCOME",
        contact_email: email,
        variables: { link: link }
      }),
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error(`Barid rejected verification email (HTTP ${response.status}).`);
  }
}
