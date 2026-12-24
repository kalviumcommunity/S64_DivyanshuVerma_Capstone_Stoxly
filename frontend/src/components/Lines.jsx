// Lines of a heading that come up out of the paper one after the other, once their block has been seen.
export default function Lines({ of }) {
  return of.map((line, i) => <span className="line" key={i} style={{ '--i': i }}><span>{line}</span></span>);
}
