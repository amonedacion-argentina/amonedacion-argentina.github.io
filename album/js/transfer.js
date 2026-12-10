// Transferencia de NFTs
let nftSeleccionado = null;
function abrirPopupTransferencia(nftId) {
    nftSeleccionado = App.estado.nfts.find(n => n.id === nftId);

    if (!nftSeleccionado) return;

    const metadata = nftSeleccionado.metadata;
    const elemAH = document.getElementById('popup-moneda-ah');
    if (elemAH && metadata && Array.isArray(metadata.attributes)) {
        const attrAH = metadata.attributes.find(attr => (attr.trait_type || '') === 'AH#');
        if (attrAH && attrAH.value) {
            elemAH.textContent = attrAH.value;
        } else {
            elemAH.textContent = '';
        }
    }

    document.getElementById('popup-nft-id').textContent = nftId;
    document.getElementById('direccion-destino').value = '';

    const inputCantidad = document.getElementById('cantidad-transferir');

    if (nftSeleccionado.cantidad > 1) {
        inputCantidad.classList.remove('hidden');
        inputCantidad.value = 1;
        inputCantidad.max = nftSeleccionado.cantidad;
    } else {
        inputCantidad.classList.add('hidden');
        inputCantidad.value = 1;
    }

    document.getElementById('popup-transferencia').classList.remove('hidden');
}

function cerrarPopupTransferencia() {
    document.getElementById('popup-transferencia').classList.add('hidden');
    nftSeleccionado = null;
}

async function confirmarTransferencia() {
    const btnEnviar = document.querySelector('#form-transferencia button[type="submit"]');
    if (!btnEnviar) return;

    btnEnviar.disabled = true;
    btnEnviar.innerText = App.estado.i18n?.transferencia?.enviando || 'Enviando...';

    try {
        const to = document.getElementById('direccion-destino').value.trim();
        const cantidadStr = document.getElementById('cantidad-transferir').value;
        const cantidad = Number(cantidadStr);

        // Verifica wallet conectada
        if (!App.estado.walletConectada || !App.estado.direccionWallet) {
            mostrarError(App.estado.i18n?.error?.walletNoConectada || 'Debe conectar su wallet.');
            return;
        }

        if (!nftSeleccionado) {
            mostrarError(App.estado.i18n?.error?.nftNoSeleccionado || 'No se ha seleccionado ningún NFT.');
            return;
        }

        // Verifica dirección
        if (!to) {
            mostrarError(App.estado.i18n?.error?.dirVacia || 'Debe ingresar una dirección de destino.');
            return;
        }

        if (!ethers.utils.isAddress(to)) {
            mostrarError(App.estado.i18n?.error?.dirInvalida || 'Dirección inválida.');
            return;
        }

        if (to.toLowerCase() === App.estado.direccionWallet.toLowerCase()) {
            mostrarError(App.estado.i18n?.error?.mismoDestino || 'No puede transferir a su propia wallet.');
            return;
        }

        // Verifica cantidad
        if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > nftSeleccionado.cantidad) {
            mostrarError(App.estado.i18n?.error?.cantidadInvalida || 'Cantidad inválida.');
            return;
        }

        // Conecta provider y signer
        const provider = new ethers.providers.Web3Provider(window.ethereum);
        const signer = provider.getSigner();

        // Verifica red Ethereum Mainnet
        const network = await provider.getNetwork();

        if (network.chainId !== 1) {
            mostrarError(App.estado.i18n?.error?.noEthereum || 'Debe conectar su wallet a Ethereum Mainnet.');
            return;
        }

        // Verifica si el destino es un contrato convencional
        const code = await provider.getCode(to);
        const esWallet7702 = code.startsWith('0xef0100') && code.length === 48; // Permite wallets con delegación EIP-7702

        if (code !== '0x' && !esWallet7702) {
            mostrarError(App.estado.i18n?.error?.noContrato || 'No se puede transferir a un contrato inteligente.');
            return;
        }

        // Ejecuta transferencia ERC-1155
        const contrato = new ethers.Contract(App.config.CONTRATO,[
                'function safeTransferFrom(address from, address to, uint256 id, uint256 amount, bytes data)'
            ], signer);

        const tx = await contrato.safeTransferFrom(App.estado.direccionWallet, to, nftSeleccionado.id, cantidad, "0x");
        await tx.wait();

        cerrarPopupTransferencia();
        await cargarTodosLosBalances();
        mostrarExito(App.estado.i18n?.transferencia?.realizada || 'Transferencia realizada.');

    } catch (error) {
        console.error('Error al transferir:', error);

        if (error.code === 'ACTION_REJECTED' || error.code === 4001) {
            mostrarError(App.estado.i18n?.error?.rechazadaUsuario || 'Transferencia cancelada por el usuario.');
        } else {
            mostrarError(App.estado.i18n?.error?.alTransferir || 'Error al realizar la transferencia.');
        }

    } finally {
        resetearBotonEnviar(btnEnviar);
    }
}

function resetearBotonEnviar(btnEnviar) {
    btnEnviar.disabled = false;
    btnEnviar.innerText = App.estado.i18n?.transferencia?.enviar || 'Enviar';
}