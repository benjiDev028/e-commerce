from enum import Enum


class IdDocumentType(str, Enum):
    voter_card = "voter_card"          # Carte d'électeur (RDC)
    national_id = "national_id"        # Carte d'identité nationale
    passport = "passport"
    driver_license = "driver_license"


# Pièces recto/verso : le verso est obligatoire.
TWO_SIDED_DOCUMENTS = {
    IdDocumentType.voter_card,
    IdDocumentType.national_id,
    IdDocumentType.driver_license,
}
