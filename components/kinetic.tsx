/** Words rise into place one after another, once. Plain text to a screen reader. */
export function KineticText({ text }: { text: string }) {
  return text.split(" ").map((word, i) => (
    <span key={`${i}-${word}`}>
      {i > 0 && " "}
      <span className="kinetic-clip"><span className="kinetic-word" style={{ animationDelay: `${i * 60}ms` }}>{word}</span></span>
    </span>
  ));
}

/** Rolls through the words and stops on the last one, so it never keeps distracting. */
export function KineticRoll({ words }: { words: [string, string, string, string] }) {
  return (
    <>
      <span className="sr-only">{words[3]}</span>
      <span className="kinetic-roll" aria-hidden="true">
        <span className="kinetic-reel">{words.map((word) => <span key={word}>{word}</span>)}</span>
      </span>
    </>
  );
}
