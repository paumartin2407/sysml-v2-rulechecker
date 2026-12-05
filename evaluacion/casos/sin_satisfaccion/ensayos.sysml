package Ensayos {
    private import Flota::*;
    private import Objetivos::*;
    
    verification pruebaEstabilidad { objective { verify estabilidad; } }
    verification pruebaAterrizaje { objective { verify aterrizaje; } }
    verification pruebaSinObjetivo { objective { } }
}
