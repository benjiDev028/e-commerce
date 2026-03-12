from fastapi import FastAPI

from fastapi.middleware.cors import CORSMiddleware

# Création des tables dans la base de données


# Initialisation de l'application FastAPI
app = FastAPI(title="register System API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Permet l'accès depuis toutes les origines
    allow_credentials=True,
    allow_methods=["*"],  # Permet toutes les méthodes HTTP (GET, POST, etc.)
    allow_headers=["*"],  # Permet tous les headers
)


@app.get("/health")
def health():
    return {"status":"Ok  user service is up and running"}
