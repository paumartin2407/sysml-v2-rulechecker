package Validacion {
    private import Sombra::*;
    private import Requisitos::*;
    private import Arquitectura::*;
    satisfy autonomia by dron;
    verification pruebaAutonomia { objective { verify autonomia; } }
    verification pruebaControl { objective { verify controlSeguro; } }
    verification pruebaHuerfana { objective { } }
}
