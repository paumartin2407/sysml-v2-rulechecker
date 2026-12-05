package Ensayos {
    private import Flota::*;
    private import Objetivos::*;
    satisfy requisitoFantasma by aeronave;
    verification pruebaEstabilidad { objective { verify estabilidad; } }
    verification pruebaAterrizaje { objective { verify aterrizaje; } }
    verification pruebaSinObjetivo { objective { } }
}
