export default function Home() {
  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <h1
          className="text-4xl font-bold mb-2"
          style={{ fontFamily: "'Orbitron', sans-serif", letterSpacing: "6px", color: "var(--accent)" }}
        >
          ECHO
        </h1>
        <h2
          className="text-2xl font-bold mb-4"
          style={{
            fontFamily: "'Orbitron', sans-serif",
            background: "linear-gradient(135deg, #e0e8f0, #7b68ee)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
          }}
        >
          ECLIPSE
        </h2>
        <p style={{ color: "var(--text-muted)", fontFamily: "'Space Grotesk', sans-serif" }}>
          AI NPC Engine — Loading...
        </p>
      </div>
    </main>
  );
}
