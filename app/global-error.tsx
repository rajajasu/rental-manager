"use client";

// Last-resort page if the whole layout fails. No details are shown.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "sans-serif", padding: "4rem 1rem", textAlign: "center" }}>
        <h1>Something went wrong</h1>
        <p>Please reload the page. {error.digest ? `Reference: ${error.digest}` : ""}</p>
      </body>
    </html>
  );
}
