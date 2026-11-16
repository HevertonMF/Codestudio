# Abre a versão web do treino no navegador (servidor local, sem instalar nada).
# Uso: python abrir_web.py   (Ctrl+C para fechar)
import functools, http.server, os, socketserver, webbrowser

PASTA_WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=PASTA_WEB)
Handler.log_message = lambda *a: None

with socketserver.TCPServer(("127.0.0.1", 0), Handler) as srv:
    url = f"http://localhost:{srv.server_address[1]}/index.html"
    print(f"Treino aberto em {url}  (Ctrl+C para sair)")
    webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nAté a próxima!")
