"""Sustituye los dos ficheros en la misma transacción de NTFS.

Si el volumen no admite transacciones, se conserva el paquete anterior y
se propaga el error. El cierre sin confirmación revierte los dos cambios.
"""

import ctypes as ct
from ctypes.wintypes import BOOL, DWORD, HANDLE, LPCWSTR, LPVOID


def sustituir(paquete, destino):
    kernel = ct.WinDLL("kernel32", use_last_error=True)
    ktm = ct.WinDLL("KtmW32", use_last_error=True)
    crear = ktm.CreateTransaction
    crear.argtypes = [LPVOID, LPVOID, DWORD, DWORD, DWORD, DWORD, LPCWSTR]
    crear.restype = HANDLE
    mover = kernel.MoveFileTransactedW
    mover.argtypes = [LPCWSTR, LPCWSTR, LPVOID, LPVOID, DWORD, HANDLE]
    mover.restype = BOOL
    confirmar = ktm.CommitTransaction
    confirmar.argtypes = [HANDLE]
    confirmar.restype = BOOL
    cerrar = kernel.CloseHandle
    cerrar.argtypes = [HANDLE]
    cerrar.restype = BOOL
    transaccion = crear(None, None, 0, 0, 0, 0, "Actualizar circuito 3D")
    if transaccion == HANDLE(-1).value:
        raise ct.WinError(ct.get_last_error())
    try:
        for nombre in ("circuito.glb", "meta.json"):
            # MOVEFILE_REPLACE_EXISTING
            if not mover(str(paquete / nombre), str(destino / nombre), None, None, 1, transaccion):
                raise ct.WinError(ct.get_last_error())
        if not confirmar(transaccion):
            raise ct.WinError(ct.get_last_error())
    finally:
        cerrar(transaccion)
