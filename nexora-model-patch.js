const fs = require("fs");

const file = "src/app/page.tsx";
let code = fs.readFileSync(file, "utf8");

function replaceOnce(oldText, newText, label) {
  if (!code.includes(oldText)) {
    console.error("GAGAL: Bagian " + label + " tidak ditemukan.");
    process.exit(1);
  }

  code = code.replace(oldText, newText);
  console.log("OK: " + label);
}

replaceOnce(
  '  const [message, setMessage] = useState("");',
  '  const [message, setMessage] = useState("");\n  const [selectedModel, setSelectedModel] = useState("GPT-6");',
  "State model AI"
);

replaceOnce(
  '    const savedEmail = localStorage.getItem("nexora-email");',
  '    const savedEmail = localStorage.getItem("nexora-email");\n    const savedModel = localStorage.getItem("nexora-model");\n    if (savedModel) setSelectedModel(savedModel);',
  "Memuat model tersimpan"
);

fs.writeFileSync(file, code);
console.log("PATCH SELESAI");
