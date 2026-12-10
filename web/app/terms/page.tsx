import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of use · Subsume" };

export default function Terms() {
  return (
    <div className="wrap doc">
      <div className="sheet">
        <h1>Terms of use</h1>
        <p>These terms are a starting draft for the beta. Have them reviewed before charging customers.</p>
        <h2>The service</h2>
        <ul>
          <li>Subsume scores how two short phrases relate. Answers come from a statistical model and can be wrong; check them before acting on them.</li>
          <li>The free plan includes 1,000 pairs a month and 20 requests a minute. Limits may change during the beta.</li>
          <li>The service is provided as is, without uptime or accuracy guarantees, while it is in beta.</li>
        </ul>
        <h2>Your data</h2>
        <ul>
          <li>The text you send is not written to logs.</li>
          <li>Each scored pair is cached for up to 30 days so repeated questions are answered instantly.</li>
          <li>Corrections you send are stored. They are used to improve the model only when you tick consent.</li>
          <li>Your email is used to identify your account and to contact you about it, nothing else.</li>
          <li>Keys are stored only as a one-way hash. Lost keys cannot be shown again; replace them on your account page.</li>
        </ul>
        <h2>Fair use</h2>
        <ul>
          <li>One free account per person or company. Do not resell the free plan or try to get around its limits.</li>
          <li>Do not send personal data you are not allowed to share with a processor.</li>
        </ul>
      </div>
    </div>
  );
}
