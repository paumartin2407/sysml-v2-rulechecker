package Validacion {
    private import Arquitectura::*;
    private import Requisitos::*;
    private import Sombra::*;
    satisfy autonomia by dron;
    verification pruebaAutonomia { objective { verify autonomia; } }
    verification pruebaControl { objective { verify controlSeguro; } }
    verification pruebaHuerfana { objective { } }
}
