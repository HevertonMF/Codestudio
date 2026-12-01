"""Crea el secreto ADMIN_CLAVE para la pestaña de administración, sin guardar la contraseña en ningún sitio.

Uso (la contraseña se escribe solo en el teclado y nunca aparece en pantalla):
    python3 scripts/clave_admin.py

Pide la contraseña dos veces y, solo si coinciden, envía a Cloudflare (wrangler secret put) la forma cifrada
"pbkdf2$iteraciones$sal$hash" (PBKDF2-SHA256, sal aleatoria), igual que las contraseñas de las cuentas.
Con --mostrar imprime el valor cifrado en lugar de enviarlo.
"""
import base64, getpass, hashlib, os, shutil, subprocess, sys

ITERACIONES = 100_000   # el máximo que acepta Cloudflare Workers


def pedir_contrasena():
    primera = getpass.getpass("Nueva contraseña de admin: ")
    if len(primera) < 10:
        sys.exit("La contraseña necesita al menos 10 caracteres. No se cambió nada.")
    if getpass.getpass("Repítela: ") != primera:
        sys.exit("Las dos contraseñas no coinciden. No se cambió nada.")
    return primera


def cifrar(contrasena):
    sal = os.urandom(16)
    hash_ = hashlib.pbkdf2_hmac("sha256", contrasena.encode("utf-8"), sal, ITERACIONES)
    return f"pbkdf2${ITERACIONES}${base64.b64encode(sal).decode()}${base64.b64encode(hash_).decode()}"


def main():
    valor = cifrar(pedir_contrasena())
    if "--mostrar" in sys.argv:
        print(valor)
        return
    wrangler = shutil.which("wrangler") or os.path.expanduser("~/.local/bin/wrangler")
    if not os.path.exists(wrangler):
        sys.exit("No encuentro wrangler. Ejecuta antes: export PATH=\"$HOME/.local/bin:$PATH\"")
    print("Enviando la contraseña cifrada a Cloudflare…")
    r = subprocess.run([wrangler, "secret", "put", "ADMIN_CLAVE"], input=valor + "\n", text=True)
    sys.exit(r.returncode)


if __name__ == "__main__":
    main()
