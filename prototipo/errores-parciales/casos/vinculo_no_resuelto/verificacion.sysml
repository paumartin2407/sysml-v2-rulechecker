package Validacion {
    private import Arquitectura::*;
    private import Requisitos::*;
    satisfy autonomia by dron;
    verification pruebaAutonomia { objective { verify requisitoInexistente; } }
    verification pruebaControl { objective { verify controlSeguro; } }
    verification pruebaHuerfana { objective { } }
}
