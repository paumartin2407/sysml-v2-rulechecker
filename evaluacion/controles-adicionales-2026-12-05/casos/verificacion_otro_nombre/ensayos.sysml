
package Ensayos {
    private import Flota::*;
    private import Objetivos::*;
    satisfy estabilidad by aeronave;
    verification pruebaEstabilidad { objective { verify requisitoInexistente; } }
    verification pruebaAterrizaje { objective { verify aterrizaje; } }
    verification pruebaSinObjetivo { objective { } }
}
