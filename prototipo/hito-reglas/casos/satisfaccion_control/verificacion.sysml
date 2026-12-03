package Validacion {
    private import Arquitectura::*;
    private import Requisitos::*;
    satisfy autonomia by dron;
    satisfy controlSeguro by dron;
    verification pruebaAutonomia { objective { verify autonomia; } }
    verification pruebaControl { objective { verify controlSeguro; } }
    verification pruebaHuerfana { objective { } }
}
