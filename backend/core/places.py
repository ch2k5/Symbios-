"""Demo service area: eastern Algiers (IA-02). Change the city here."""

COMMUNES = {
    "Bab Ezzouar": (36.7206, 3.1828),
    "Dar El Beïda": (36.7133, 3.2125),
    "El Harrach": (36.7167, 3.1333),
    "Oued Smar": (36.7090, 3.1660),
    "Baraki": (36.6666, 3.0960),
    "Bachdjerrah": (36.7230, 3.1130),
    "Kouba": (36.7250, 3.0850),
    "Birkhadem": (36.7150, 3.0500),
    "Rouïba": (36.7380, 3.2800),
    "Les Eucalyptus": (36.6640, 3.1480),
}
AREA = {"south": 36.55, "north": 36.85, "west": 2.90, "east": 3.45}


def in_area(lat: float, lng: float) -> bool:
    return AREA["south"] <= lat <= AREA["north"] and AREA["west"] <= lng <= AREA["east"]
