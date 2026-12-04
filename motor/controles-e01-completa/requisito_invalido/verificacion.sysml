package Validacion {
    private import Arquitectura::*;
    private import Requisitos::*;
    satisfy inexistente by dron;
    verification pruebaAutonomia { objective { verify autonomia; } }
    verification pruebaControl { objective { verify controlSeguro; } }
    verification pruebaHuerfana { objective { } }
}
