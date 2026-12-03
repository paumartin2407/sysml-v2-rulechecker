package Arquitectura {
    private import ScalarValues::*;
    private import TiposDron::*;
    part def Dron {
        attribute masa : Real;
        part motor : Motor;
        part motor : Motor;
        part control : Control;
        part bateria;
        connection enlace connect control to motor;
    }
    part dron : Dron;
}
