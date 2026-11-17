# Abre la versión web del entrenamiento en el navegador (servidor local, sin instalar nada).
# Uso: python abrir_web.py   (Ctrl+C para cerrar)
import functools, http.server, os, socketserver, webbrowser

CARPETA_WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
Manejador = functools.partial(http.server.SimpleHTTPRequestHandler, directory=CARPETA_WEB)
Manejador.log_message = lambda *a: None

with socketserver.TCPServer(("127.0.0.1", 0), Manejador) as servidor:
    url = f"http://localhost:{servidor.server_address[1]}/index.html"
    print(f"Treino aberto em {url}  (Ctrl+C para sair)")
    webbrowser.open(url)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nAté a próxima!")
