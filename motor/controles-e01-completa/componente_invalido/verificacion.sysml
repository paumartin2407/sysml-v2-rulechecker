package Validacion {
    private import Arquitectura::*;
    private import Requisitos::*;
    satisfy autonomia by fantasma;
    verification pruebaAutonomia { objective { verify autonomia; } }
    verification pruebaControl { objective { verify controlSeguro; } }
    verification pruebaHuerfana { objective { } }
}
