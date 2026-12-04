package Validacion {
    private import Arquitectura::*;
    private import Requisitos::*;
    satisfy Requisitos::autonomia by Arquitectura::dron;
    verification pruebaAutonomia { objective { verify Requisitos::autonomia; } }
    verification pruebaControl { objective { verify controlSeguro; } }
    verification pruebaHuerfana { objective { } }
}
