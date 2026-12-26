const fs = require("fs");
const file = "src/app/page.tsx";
let code = fs.readFileSync(file, "utf8");

if (!code.includes('from "@/lib/supabase"')) {
  code = code.replace(
    '} from "lucide-react";',
    '} from "lucide-react";\nimport { supabase } from "@/lib/supabase";'
  );
}

const effect = `  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 1800);

    const savedModel = localStorage.getItem("nexora-model");
    if (savedModel) setSelectedModel(savedModel);

    try {
      setChats(JSON.parse(localStorage.getItem("nexora-chats") || "[]"));
    } catch {
      setChats([]);
    }

    async function restoreSession() {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        setNotice("Gagal memulihkan sesi. Silakan login kembali.");
        return;
      }

      const user = data.session?.user;
      if (user) {
        setLoggedIn(true);
        setEmail(user.email || "");
        setName(
          user.user_metadata?.full_name ||
          user.email?.split("@")[0] ||
          "NEXORA User"
        );
      }
    }

    restoreSession();

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session?.user) {
          setLoggedIn(true);
          setEmail(session.user.email || "");
          setName(
            session.user.user_metadata?.full_name ||
            session.user.email?.split("@")[0] ||
            "NEXORA User"
          );
        } else {
          setLoggedIn(false);
        }
      }
    );

    return () => {
      clearTimeout(timer);
      authListener.subscription.unsubscribe();
    };
  }, []);`;

const effectRegex = /  useEffect\(\(\) => \{[\s\S]*?\n  \}, \[\]\);/;
if (!effectRegex.test(code)) {
  console.error("GAGAL: blok useEffect tidak ditemukan.");
  process.exit(1);
}
code = code.replace(effectRegex, effect);

const authFunctions = `  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("Memproses autentikasi...");

    const data = new FormData(event.currentTarget);
    const enteredEmail = String(data.get("email") || "").trim();
    const enteredPassword = String(data.get("password") || "");

    if (!enteredEmail || enteredPassword.length < 6) {
      setNotice("Masukkan email dan password minimal 6 karakter.");
      return;
    }

    try {
      if (mode === "register") {
        const { data: result, error } = await supabase.auth.signUp({
          email: enteredEmail,
          password: enteredPassword,
          options: {
            data: {
              full_name: enteredEmail.split("@")[0] || "NEXORA User"
            }
          }
        });

        if (error) throw error;

        if (!result.session) {
          setNotice("Pendaftaran berhasil. Periksa email untuk konfirmasi akun sebelum login.");
          return;
        }

        setNotice("Akun berhasil dibuat.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: enteredEmail,
          password: enteredPassword
        });

        if (error) throw error;
        setNotice("");
      }

      setSection("Dashboard");
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : "Terjadi kesalahan autentikasi.";
      setNotice(message);
    }
  }

  async function logout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      setNotice("Gagal keluar: " + error.message);
      return;
    }

    setLoggedIn(false);
    setSection("Dashboard");
    setNotice("");
  }

`;

const functionsRegex = /  function handleSubmit\(event: FormEvent<HTMLFormElement>\) \{[\s\S]*?\n  function sendMessage/;
if (!functionsRegex.test(code)) {
  console.error("GAGAL: blok handleSubmit/logout tidak ditemukan.");
  process.exit(1);
}
code = code.replace(functionsRegex, authFunctions + "  function sendMessage");

code = code.replace(
  "Create your local preview account.",
  "Create your NEXORA account securely."
);
code = code.replace(
  "LOCAL PREVIEW · SERVER AUTHENTICATION NOT ACTIVE",
  "SECURED BY SUPABASE AUTHENTICATION"
);
code = code.replace(
  '<small>Preview account</small>',
  '<small>Authenticated account</small>'
);
code = code.replace(
  '<span className="system-status"><span /> PREVIEW MODE</span>',
  '<span className="system-status"><span /> SECURE SESSION</span>'
);

fs.writeFileSync(file, code);
console.log("PATCH BERHASIL: Supabase Auth terpasang.");
