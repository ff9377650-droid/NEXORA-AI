#!/data/data/com.termux/files/usr/bin/bash

FILE="src/app/page.tsx"

if [ ! -f "$FILE" ]; then
  echo "ERROR: src/app/page.tsx tidak ditemukan."
  exit 1
fi

if grep -q 'emailRedirectTo:' "$FILE"; then
  echo "Memeriksa dan memperbaiki posisi emailRedirectTo..."

  awk '
  /const \{ data: result, error \} = await supabase\.auth\.signUp/ {
    inside = 1
    found = 1
  }

  inside && /emailRedirectTo:/ {
    redirect = $0
    next
  }

  inside && /options: \{/ {
    print
    if (redirect != "") {
      sub(/^[[:space:]]*/, "", redirect)
      print "            " redirect
      redirect = ""
    }
    next
  }

  {
    print
  }

  inside && /\}\);/ {
    inside = 0
  }

  END {
    if (!found) exit 2
    if (redirect != "") exit 3
  }
  ' "$FILE" > page-fixed.tsx

  if [ $? -ne 0 ]; then
    rm -f page-fixed.tsx
    echo "ERROR: Perbaikan dibatalkan."
    exit 1
  fi

  cp "$FILE" page-backup.tsx
  mv page-fixed.tsx "$FILE"

  echo "Berhasil memperbaiki posisi emailRedirectTo."
else
  echo "emailRedirectTo tidak ditemukan. Tidak ada perubahan."
  exit 1
fi
