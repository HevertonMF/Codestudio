"""Crea el secreto ADMIN_CLAVE para la pestaña de administración, sin guardar la contraseña en ningún sitio.

Uso (la contraseña se escribe solo en el teclado y nunca aparece en pantalla):
    python3 scripts/clave_admin.py | wrangler secret put ADMIN_CLAVE

Guarda solo "pbkdf2$iteraciones$sal$hash" (PBKDF2-SHA256, sal aleatoria), igual que las contraseñas de las cuentas.
"""
import base64, getpass, hashlib, os, sys

ITERACIONES = 100_000   # el máximo que acepta Cloudflare Workers

def main():
    primera = getpass.getpass("Nueva contraseña de admin: ")
    if len(primera) < 10:
        sys.exit("La contraseña necesita al menos 10 caracteres.")
    if getpass.getpass("Repítela: ") != primera:
        sys.exit("Las dos contraseñas no coinciden.")
    sal = os.urandom(16)
    hash_ = hashlib.pbkdf2_hmac("sha256", primera.encode("utf-8"), sal, ITERACIONES)
    print(f"pbkdf2${ITERACIONES}${base64.b64encode(sal).decode()}${base64.b64encode(hash_).decode()}")
    print("Listo: la contraseña cifrada se envió a wrangler.", file=sys.stderr)

if __name__ == "__main__":
    main()
