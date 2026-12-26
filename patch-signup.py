from pathlib import Path

file = Path("src/app/page.tsx")
content = file.read_text()

old = '''        const { data: result, error } = await supabase.auth.signUp({
          email: enteredEmail,
          password: enteredPassword,
          options: {
            data: {
              full_name: enteredEmail.split("@")[0] || "NEXORA User"
            }
          }
        });'''

new = '''        const { data: result, error } = await supabase.auth.signUp({
          email: enteredEmail,
          password: enteredPassword,
          options: {
            emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/email-confirmed.html`,
            data: {
              full_name: enteredEmail.split("@")[0] || "NEXORA User"
            }
          }
        });'''

count = content.count(old)

if count != 1:
    raise SystemExit(f"Perubahan dibatalkan: ditemukan {count} bagian yang cocok, seharusnya 1.")

file.write_text(content.replace(old, new, 1))
print("Berhasil: alamat konfirmasi email sudah ditambahkan.")
