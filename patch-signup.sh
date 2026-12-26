#!/data/data/com.termux/files/usr/bin/bash

FILE="src/app/page.tsx"

if [ ! -f "$FILE" ]; then
  echo "File $FILE tidak ditemukan. Pastikan berada di folder repository."
  exit 1
fi

OLD='''        const { data: result, error } = await supabase.auth.signUp({
          email: enteredEmail,
          password: enteredPassword,
          options: {
            data: {
              full_name: enteredEmail.split("@")[0] || "NEXORA User"
            }
          }
        });'''

NEW='''        const { data: result, error } = await supabase.auth.signUp({
          email: enteredEmail,
          password: enteredPassword,
          options: {
            emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/email-confirmed.html`,
            data: {
              full_name: enteredEmail.split("@")[0] || "NEXORA User"
            }
          }
        });'''

if ! grep -Fq 'emailRedirectTo:' "$FILE" && grep -Fq 'const { data: result, error } = await supabase.auth.signUp({' "$FILE"; then
  sed -i '/const { data: result, error } = await supabase.auth.signUp({/a\
          emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/email-confirmed.html`,' "$FILE"
  echo "Berhasil menambahkan emailRedirectTo."
else
  echo "Perubahan dibatalkan. Periksa apakah kode sudah pernah diubah."
  exit 1
fi
