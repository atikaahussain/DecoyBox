import npmMark from "../assets/npm.svg";
import pythonMark from "../assets/python.svg";
import { Segments } from "./ui/segments";
import type { Eco } from "../check/parse";

export function RegistryIcon({ eco }: { eco: Eco }) {
  return <img src={eco === "PyPI" ? pythonMark : npmMark} alt="" width={16} height={16} className="size-4 shrink-0 object-contain" />;
}

export function EcoPicker({ eco, onChange }: { eco: Eco; onChange: (e: Eco) => void }) {
  return (
    <Segments label="Registry for plain names" value={eco} onChange={onChange} options={[
      { value: "PyPI", label: <><RegistryIcon eco="PyPI" />Python</> },
      { value: "npm", label: <><RegistryIcon eco="npm" />npm</> },
    ]} />
  );
}
