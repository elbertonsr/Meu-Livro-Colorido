/**
 * APLICATIVO: Meu Livro Colorido
 * TEMA: Dark Mágico
 * ARQUITETURA: Vanilla JS componentizado com estilos acoplados, Local Storage e Galeria
 */

// --- INJEÇÃO DE ESTILOS PERSONALIZADOS (CSS in JS) ---
const styleTag = document.createElement('style');
styleTag.textContent = `
    .magic-glow {
        box-shadow: 0 0 20px rgba(139, 92, 246, 0.4);
        text-shadow: 0 0 10px rgba(217, 70, 239, 0.6);
    }
    .neon-border-glow {
        box-shadow: 0 0 15px rgba(6, 182, 212, 0.3);
        border: 1px solid rgba(6, 182, 212, 0.5);
    }
    .canvas-container {
        position: relative;
        touch-action: none;
    }
    .pixelated {
        image-rendering: pixelated;
    }
    /* Scrollbar Estilizado para a Paleta */
    .palette-scroll {
        overflow-x: auto;
        scrollbar-width: thin;
        scrollbar-color: rgba(139, 92, 246, 0.8) rgba(255, 255, 255, 0.05);
    }
    .palette-scroll::-webkit-scrollbar {
        height: 6px;
    }
    .palette-scroll::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 10px;
    }
    .palette-scroll::-webkit-scrollbar-thumb {
        background: rgba(139, 92, 246, 0.8);
        border-radius: 10px;
    }
    .modal-overlay {
        background: rgba(0, 0, 0, 0.7);
        backdrop-filter: blur(5px);
    }
`;
document.head.appendChild(styleTag);

// --- ESTADO GLOBAL DA APLICAÇÃO ---
const AppState = {
    view: 'menu', // 'menu', 'editor', 'gallery'
    gallery: [],  // Armazena todos os livros (desenhos) salvos
    currentId: null, // ID do desenho atual aberto
    currentImageSrc: null, 
    progressImageSrc: null, 
    currentColor: '#d946ef',
    tempColor: '#ff0000', // Usado para o modal de confirmação
    undoStack: [], 
    maxUndo: 10,
    palette: [
        '#ffffff', // Adicionado: Branco no início funcionando como borracha
        '#d946ef', '#8b5cf6', '#3b82f6', '#06b6d4', 
        '#10b981', '#22c55e', '#eab308', '#ff9900', 
        '#ef4444', '#f43f5e', '#000000'
    ]
};

// Elementos Globais
let lineCanvas = null;  
let colorCanvas = null; 
let ctxLine = null;
let ctxColor = null;

// --- PERSISTÊNCIA E GALERIA (LOCAL STORAGE OTIMIZADO) ---
function loadGalleryData() {
    try {
        const data = localStorage.getItem('mlc_gallery');
        AppState.gallery = data ? JSON.parse(data) : [];
    } catch (e) {
        AppState.gallery = [];
    }
}

function saveToMemory() {
    if (!colorCanvas || !AppState.currentImageSrc) return;
    
    // Converte para JPEG 80% para economizar memória do dispositivo (evita crash do localStorage)
    const progressData = colorCanvas.toDataURL('image/jpeg', 0.8);
    
    // Se não tiver ID, gera um (novo desenho)
    if (!AppState.currentId) {
        AppState.currentId = Date.now().toString();
    }
    
    const existingIndex = AppState.gallery.findIndex(g => g.id === AppState.currentId);
    if (existingIndex > -1) {
        AppState.gallery[existingIndex].progress = progressData;
        AppState.gallery[existingIndex].updatedAt = new Date().toISOString();
    } else {
        AppState.gallery.unshift({
            id: AppState.currentId,
            original: AppState.currentImageSrc,
            progress: progressData,
            updatedAt: new Date().toISOString()
        });
    }
    
    try {
        localStorage.setItem('mlc_gallery', JSON.stringify(AppState.gallery));
    } catch (e) {
        console.warn("Memória cheia ao salvar!");
        alert("Atenção: A memória do celular está cheia. Apague desenhos antigos em 'Meus Livros'.");
    }
}

// Otimiza a imagem inserida pelo usuário antes de salvar
function optimizeAndLoadImage(dataUrl, callback) {
    const img = new Image();
    img.onload = () => {
        const cvs = document.createElement('canvas');
        const MAX = 1000;
        let w = img.width, h = img.height;
        if (w > h && w > MAX) { h *= MAX / w; w = MAX; } 
        else if (h > w && h > MAX) { w *= MAX / h; h = MAX; }
        
        cvs.width = w; cvs.height = h;
        const ctx = cvs.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        
        callback(cvs.toDataURL('image/jpeg', 0.8));
    };
    img.src = dataUrl;
}

// --- CONTROLLER PRINCIPAL ---
function init() {
    loadGalleryData();
    render();
}

function render() {
    const appContainer = document.getElementById('app');
    
    if (AppState.view === 'menu') {
        appContainer.innerHTML = renderMenuView();
        bindMenuEvents();
    } else if (AppState.view === 'gallery') {
        appContainer.innerHTML = renderGalleryView();
        bindGalleryEvents();
    } else if (AppState.view === 'editor') {
        appContainer.innerHTML = renderEditorView();
        bindEditorEvents();
        setupCanvases();
    }
}

// --- VIEW: MENU INICIAL ---
function renderMenuView() {
    return `
        <div class="flex-1 flex flex-col items-center justify-center p-6 bg-gradient-to-b from-magic-dark via-[#120e26] to-magic-dark relative overflow-y-auto">
            <div class="absolute w-72 h-72 bg-magic-primary/10 rounded-full blur-3xl top-1/4 left-1/4 animate-pulse"></div>
            <div class="absolute w-64 h-64 bg-magic-accent/10 rounded-full blur-3xl bottom-1/4 right-1/4 animate-pulse"></div>
            
            <div class="text-center z-10 max-w-md w-full py-10">
                <div class="mb-6 inline-block bg-magic-card p-5 rounded-3xl neon-border-glow text-magic-accent transform rotate-3 hover:rotate-0 transition-all duration-300">
                    <i class="fa-solid fa-wand-magic-sparkles text-5xl animate-bounce"></i>
                </div>
                
                <h1 class="text-4xl md:text-5xl font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-magic-accent via-magic-primary to-magic-neon magic-glow mb-2">
                    MEU LIVRO
                </h1>
                <h2 class="text-xl font-bold text-gray-300 tracking-wide mb-8">
                    Colorido ✨
                </h2>
                
                <div class="space-y-4">
                    <button id="btnOpenGallery" class="w-full flex items-center justify-between p-4 bg-magic-card/90 backdrop-blur-md rounded-2xl border border-magic-neon/50 shadow-[0_0_15px_rgba(6,182,212,0.2)] hover:scale-[1.02] active:scale-95 transition-all group">
                        <div class="flex items-center gap-4">
                            <div class="w-12 h-12 rounded-xl bg-magic-dark flex items-center justify-center border border-magic-primary/30 text-magic-primary group-hover:text-magic-neon">
                                <i class="fa-solid fa-book-open text-xl"></i>
                            </div>
                            <div class="text-left">
                                <h3 class="text-md font-bold text-white">Meus Livros</h3>
                                <p class="text-xs text-gray-400">Ver desenhos salvos (${AppState.gallery.length})</p>
                            </div>
                        </div>
                        <i class="fa-solid fa-chevron-right text-gray-500"></i>
                    </button>

                    <div class="bg-magic-card/80 backdrop-blur-md p-6 rounded-3xl border border-white/5 shadow-2xl">
                        <label class="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-magic-primary/40 hover:border-magic-accent/80 bg-magic-dark/50 rounded-2xl cursor-pointer transition-all duration-300 group active:scale-95">
                            <i class="fa-solid fa-plus text-3xl text-magic-primary group-hover:text-magic-accent mb-2 transition-colors"></i>
                            <p class="text-sm font-semibold text-gray-300">Novo Desenho</p>
                            <input id="imageUploader" type="file" accept="image/*" class="hidden" />
                        </label>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// --- VIEW: GALERIA (MEUS LIVROS) ---
function renderGalleryView() {
    let gridContent = '';
    if (AppState.gallery.length === 0) {
        gridContent = `<div class="col-span-2 text-center text-gray-500 py-10">Você ainda não salvou nenhum desenho.</div>`;
    } else {
        gridContent = AppState.gallery.map(item => `
            <div class="relative bg-magic-card p-2 rounded-2xl border border-white/10 shadow-lg group">
                <button class="btn-open-drawing w-full aspect-square rounded-xl overflow-hidden active:scale-95 transition-all" data-id="${item.id}">
                    <img src="${item.progress || item.original}" class="w-full h-full object-cover bg-white" />
                </button>
                <button class="btn-delete-drawing absolute -top-2 -right-2 w-8 h-8 bg-red-600 rounded-full text-white shadow-lg active:scale-90 flex items-center justify-center border-2 border-magic-dark" data-id="${item.id}">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </div>
        `).join('');
    }

    return `
        <div class="h-16 bg-magic-card/90 border-b border-white/5 px-4 flex items-center z-20 shadow-lg shrink-0">
            <button id="btnBackToMenu" class="flex items-center justify-center w-10 h-10 rounded-xl bg-magic-dark hover:bg-white/5 active:scale-95 text-gray-300 transition-all mr-4">
                <i class="fa-solid fa-chevron-left text-lg"></i>
            </button>
            <h2 class="font-bold text-lg text-magic-neon"><i class="fa-solid fa-book-open"></i> Meus Livros</h2>
        </div>
        <div class="flex-1 overflow-y-auto p-4 bg-[#090712]">
            <div class="grid grid-cols-2 md:grid-cols-3 gap-4 max-w-2xl mx-auto pb-10">
                ${gridContent}
            </div>
        </div>
    `;
}

// --- VIEW: EDITOR DE COLORIR ---
function renderEditorView() {
    return `
        <div class="h-16 bg-magic-card/90 border-b border-white/5 px-4 flex items-center justify-between z-20 shadow-lg shrink-0">
            <button id="btnBackToGal" class="flex items-center justify-center w-10 h-10 rounded-xl bg-magic-dark hover:bg-white/5 active:scale-95 text-gray-300 transition-all">
                <i class="fa-solid fa-chevron-left text-lg"></i>
            </button>
            
            <div class="flex gap-2">
                <button id="btnUndo" class="flex items-center justify-center px-4 h-10 rounded-xl bg-magic-dark border border-white/10 text-gray-300 hover:text-white active:scale-95 transition-all text-sm gap-2 ${AppState.undoStack.length === 0 ? 'opacity-50 cursor-not-allowed' : ''}">
                    <i class="fa-solid fa-rotate-left"></i>
                </button>
                <button id="btnClear" class="flex items-center justify-center w-10 h-10 rounded-xl bg-red-950/40 border border-red-500/20 text-red-400 active:scale-95 transition-all">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        </div>

        <div class="flex-1 flex items-center justify-center p-4 bg-[#090712] overflow-hidden relative">
            <div id="canvasFrame" class="canvas-container bg-white rounded-xl shadow-[0_0_30px_rgba(0,0,0,0.8)] overflow-hidden max-w-full max-h-full aspect-auto">
                <canvas id="colorCanvas" class="absolute top-0 left-0 w-full h-full z-10 pixelated"></canvas>
                <canvas id="lineCanvas" class="relative top-0 left-0 w-full h-full z-20 pointer-events-auto mix-blend-multiply"></canvas>
            </div>
            ${renderColorPickerModal()}
        </div>

        <div class="bg-magic-card/95 border-t border-white/5 pb-6 pt-4 px-4 shadow-[0_-10px_25px_rgba(0,0,0,0.5)] z-20 shrink-0" id="paletteContainer">
            ${renderPaletteView()}
        </div>
    `;
}

function renderPaletteView() {
    return `
        <div class="max-w-md mx-auto flex flex-col gap-3">
            <div class="flex items-center justify-between px-1 text-xs text-gray-400">
                <span class="flex items-center gap-1"><i class="fa-solid fa-palette text-magic-neon"></i> Deslize para ver mais</span>
                <span class="uppercase tracking-widest font-bold text-[10px] text-magic-primary">Paleta</span>
            </div>
            
            <div class="flex items-center gap-3 py-3 px-1 palette-scroll snap-x">
                <button id="btnOpenColorModal" class="flex-shrink-0 snap-start w-12 h-12 rounded-2xl transition-all duration-200 flex items-center justify-center bg-gradient-to-br from-red-500 via-green-500 to-blue-500 shadow-lg active:scale-95" style="border: 2px solid rgba(255,255,255,0.2);">
                    <i class="fa-solid fa-plus text-white drop-shadow-md text-xl"></i>
                </button>
                
                ${AppState.palette.map(color => `
                    <button 
                        data-color="${color}"
                        class="color-dot w-12 h-12 rounded-2xl flex-shrink-0 snap-start transition-all duration-200 transform active:scale-90 relative ${AppState.currentColor === color ? 'scale-110 ring-4 ring-magic-neon shadow-lg' : 'opacity-80'}"
                        style="background-color: ${color}; border: 2px solid rgba(255,255,255,0.2);"
                    >
                        ${color === '#ffffff' ? '<i class="fa-solid fa-eraser text-gray-800 drop-shadow-sm absolute inset-0 flex items-center justify-center text-lg"></i>' : ''}
                    </button>
                `).join('')}
            </div>
        </div>
    `;
}

function renderColorPickerModal() {
    return `
        <div id="customColorModal" class="absolute inset-0 z-50 modal-overlay flex items-center justify-center hidden opacity-0 transition-opacity duration-300">
            <div class="bg-magic-card border border-magic-primary/30 p-6 rounded-3xl w-72 shadow-[0_0_40px_rgba(139,92,246,0.3)] transform scale-95 transition-transform duration-300" id="modalBox">
                <h3 class="text-white font-bold text-lg mb-4 text-center">Criar Cor Mágica</h3>
                
                <div class="flex justify-center mb-6 relative">
                    <input type="color" id="nativeColorPicker" class="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10" value="${AppState.tempColor}">
                    <div id="colorPreview" class="w-24 h-24 rounded-full border-4 border-white/20 shadow-inner flex items-center justify-center bg-[${AppState.tempColor}]">
                        <i class="fa-solid fa-palette text-white/50 text-2xl"></i>
                    </div>
                </div>
                <p class="text-xs text-center text-gray-400 mb-6">Toque no círculo acima para abrir a paleta do celular e misturar sua cor.</p>
                
                <div class="flex gap-3">
                    <button id="btnCancelColor" class="flex-1 py-3 rounded-xl bg-white/5 text-gray-300 font-semibold active:scale-95 transition-all">Cancelar</button>
                    <button id="btnConfirmColor" class="flex-1 py-3 rounded-xl bg-magic-primary text-white font-bold active:scale-95 transition-all shadow-lg shadow-magic-primary/30">Salvar</button>
                </div>
            </div>
        </div>
    `;
}


// --- EVENTOS DA VIEW MENU ---
function bindMenuEvents() {
    document.getElementById('btnOpenGallery')?.addEventListener('click', () => {
        AppState.view = 'gallery';
        render();
    });

    const uploader = document.getElementById('imageUploader');
    if (uploader) {
        uploader.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (event) => {
                // Otimiza imagem e inicia novo editor
                optimizeAndLoadImage(event.target.result, (compressedData) => {
                    AppState.currentId = null; // Reseta ID para criar novo livro
                    AppState.currentImageSrc = compressedData;
                    AppState.progressImageSrc = null; 
                    AppState.view = 'editor';
                    AppState.undoStack = [];
                    render();
                });
            };
            reader.readAsDataURL(file);
        });
    }
}

// --- EVENTOS DA VIEW GALERIA ---
function bindGalleryEvents() {
    document.getElementById('btnBackToMenu').addEventListener('click', () => {
        AppState.view = 'menu';
        render();
    });

    // Abrir Desenho
    document.querySelectorAll('.btn-open-drawing').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            const item = AppState.gallery.find(g => g.id === id);
            if (item) {
                AppState.currentId = item.id;
                AppState.currentImageSrc = item.original;
                AppState.progressImageSrc = item.progress;
                AppState.view = 'editor';
                AppState.undoStack = [];
                render();
            }
        });
    });

    // Deletar Desenho
    document.querySelectorAll('.btn-delete-drawing').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            if (confirm("Tem certeza que deseja apagar este desenho mágico para sempre?")) {
                AppState.gallery = AppState.gallery.filter(g => g.id !== id);
                localStorage.setItem('mlc_gallery', JSON.stringify(AppState.gallery));
                render(); // Recarrega a galeria
            }
        });
    });
}

// --- EVENTOS DO EDITOR (BOTOES, DESFAZER, PALETA, MODAL) ---
function bindEditorEvents() {
    // Voltar pro menu/galeria
    document.getElementById('btnBackToGal').addEventListener('click', () => {
        saveToMemory();
        AppState.view = 'gallery';
        render();
    });

    // Limpar e Recomeçar
    document.getElementById('btnClear').addEventListener('click', () => {
        if (confirm("Quer apagar todas as cores e recomeçar?")) {
            pushToUndoStack();
            ctxColor.fillStyle = '#FFFFFF';
            ctxColor.fillRect(0, 0, colorCanvas.width, colorCanvas.height);
            saveToMemory();
        }
    });

    // Desfazer Ação (Undo)
    document.getElementById('btnUndo').addEventListener('click', () => {
        if (AppState.undoStack.length > 0) {
            const lastState = AppState.undoStack.pop();
            ctxColor.putImageData(lastState, 0, 0);
            saveToMemory();
            if(AppState.undoStack.length === 0) {
                document.getElementById('btnUndo').classList.add('opacity-50', 'cursor-not-allowed');
            }
        }
    });

    bindPaletteEvents();
    bindColorModalEvents();
}

function bindPaletteEvents() {
    const dots = document.querySelectorAll('.color-dot');
    dots.forEach(dot => {
        dot.addEventListener('click', (e) => {
            AppState.currentColor = e.currentTarget.getAttribute('data-color');
            updatePaletteUI();
        });
    });
}

function updatePaletteUI() {
    const dots = document.querySelectorAll('.color-dot');
    dots.forEach(d => {
        if(d.getAttribute('data-color') === AppState.currentColor) {
            d.classList.add('scale-110', 'ring-4', 'ring-magic-neon', 'shadow-lg');
            d.classList.remove('opacity-80');
        } else {
            d.classList.remove('scale-110', 'ring-4', 'ring-magic-neon', 'shadow-lg');
            d.classList.add('opacity-80');
        }
    });
}

// Lógica do Modal de Confirmação de Cor
function bindColorModalEvents() {
    const modal = document.getElementById('customColorModal');
    const modalBox = document.getElementById('modalBox');
    const picker = document.getElementById('nativeColorPicker');
    const preview = document.getElementById('colorPreview');

    // Abre Modal
    document.getElementById('btnOpenColorModal').addEventListener('click', () => {
        modal.classList.remove('hidden');
        setTimeout(() => {
            modal.classList.remove('opacity-0');
            modalBox.classList.remove('scale-95');
        }, 10);
    });

    // Atualiza preview quando criança mexe na paleta nativa
    picker.addEventListener('input', (e) => {
        AppState.tempColor = e.target.value;
        preview.style.backgroundColor = AppState.tempColor;
    });

    // Cancela
    document.getElementById('btnCancelColor').addEventListener('click', closeModal);

    // Confirma
    document.getElementById('btnConfirmColor').addEventListener('click', () => {
        AppState.currentColor = AppState.tempColor;
        
        // Adiciona cor na paleta após o branco (índice 1) para não empurrar a borracha
        if (!AppState.palette.includes(AppState.tempColor)) {
            AppState.palette.splice(1, 0, AppState.tempColor);
        }
        
        closeModal();
        document.getElementById('paletteContainer').innerHTML = renderPaletteView();
        bindPaletteEvents(); 
        bindColorModalEvents(); // Re-liga eventos após substituir DOM
        updatePaletteUI();
    });

    function closeModal() {
        modal.classList.add('opacity-0');
        modalBox.classList.add('scale-95');
        setTimeout(() => modal.classList.add('hidden'), 300);
    }
}

// --- ENGENHARIA DE CANVASES (SETUP & RENDER) ---
function setupCanvases() {
    const imgSrc = AppState.currentImageSrc;
    if (!imgSrc) return;

    lineCanvas = document.getElementById('lineCanvas');
    colorCanvas = document.getElementById('colorCanvas');
    const container = document.getElementById('canvasFrame');

    ctxLine = lineCanvas.getContext('2d', { willReadFrequently: true });
    ctxColor = colorCanvas.getContext('2d', { willReadFrequently: true });

    const img = new Image();
    img.onload = () => {
        const maxWidth = window.innerWidth - 32;
        const maxHeight = window.innerHeight - 250; 
        
        let width = img.width;
        let height = img.height;
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width = Math.floor(width * ratio);
        height = Math.floor(height * ratio);

        container.style.width = width + 'px';
        container.style.height = height + 'px';
        lineCanvas.width = width;
        lineCanvas.height = height;
        colorCanvas.width = width;
        colorCanvas.height = height;

        ctxLine.drawImage(img, 0, 0, width, height);
        applyContrastFilter(ctxLine, width, height);

        if (AppState.progressImageSrc) {
            const progImg = new Image();
            progImg.onload = () => {
                ctxColor.drawImage(progImg, 0, 0, width, height);
            };
            progImg.src = AppState.progressImageSrc;
        } else {
            ctxColor.fillStyle = '#FFFFFF';
            ctxColor.fillRect(0, 0, width, height);
            saveToMemory(); 
        }

        lineCanvas.addEventListener('touchstart', handleCanvasTouch, { passive: false });
        lineCanvas.addEventListener('mousedown', handleCanvasMouseDown);
    };
    img.src = imgSrc;
}

function applyContrastFilter(ctx, width, height) {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const threshold = 150; 
    for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i+1], b = data[i+2];
        const grayscale = 0.299 * r + 0.587 * g + 0.114 * b;
        const color = grayscale > threshold ? 255 : 0;
        data[i] = data[i+1] = data[i+2] = color;
    }
    ctx.putImageData(imgData, 0, 0);
}

// --- LÓGICA DE PINTURA (TOQUE, UNDO, BALDE) ---
function pushToUndoStack() {
    if (AppState.undoStack.length >= AppState.maxUndo) {
        AppState.undoStack.shift(); 
    }
    const currentState = ctxColor.getImageData(0, 0, colorCanvas.width, colorCanvas.height);
    AppState.undoStack.push(currentState);
    
    document.getElementById('btnUndo').classList.remove('opacity-50', 'cursor-not-allowed');
}

function handleCanvasTouch(e) {
    e.preventDefault(); 
    if (e.touches.length === 0) return;
    const rect = lineCanvas.getBoundingClientRect();
    const x = Math.floor(e.touches[0].clientX - rect.left);
    const y = Math.floor(e.touches[0].clientY - rect.top);
    executePaintFill(x, y);
}

function handleCanvasMouseDown(e) {
    const rect = lineCanvas.getBoundingClientRect();
    const x = Math.floor(e.clientX - rect.left);
    const y = Math.floor(e.clientY - rect.top);
    executePaintFill(x, y);
}

function executePaintFill(startX, startY) {
    if (startX < 0 || startX >= colorCanvas.width || startY < 0 || startY >= colorCanvas.height) return;
    
    pushToUndoStack();

    const parsedColor = parseHexToRgba(AppState.currentColor);
    const painted = floodFill(colorCanvas, lineCanvas, startX, startY, parsedColor);
    
    if(painted) saveToMemory();
}

function parseHexToRgba(hex) {
    const c = hex.replace('#','');
    const rgb = parseInt(c, 16);
    return { r: (rgb >> 16) & 0xff, g: (rgb >> 8) & 0xff, b: rgb & 0xff, a: 255 };
}

// Algoritmo Otimizado Flood Fill
function floodFill(targetCanvas, referenceCanvas, startX, startY, fillColor) {
    const w = targetCanvas.width, h = targetCanvas.height;
    const tgtData = ctxColor.getImageData(0, 0, w, h);
    const refData = ctxLine.getImageData(0, 0, w, h);
    
    const startPos = (startY * w + startX) * 4;
    const tR = tgtData.data[startPos], tG = tgtData.data[startPos+1], tB = tgtData.data[startPos+2];
    
    if (refData.data[startPos] < 50) return false; 
    if (tR === fillColor.r && tG === fillColor.g && tB === fillColor.b) return false; 
    
    const stack = [[startX, startY]];
    
    while (stack.length > 0) {
        let [x, y] = stack.pop();
        let pos = (y * w + x) * 4;
        
        while (y >= 0 && refData.data[pos] > 50 && tgtData.data[pos] === tR && tgtData.data[pos+1] === tG && tgtData.data[pos+2] === tB) {
            y--; pos -= w * 4;
        }
        
        pos += w * 4; y++;
        let reachL = false, reachR = false;
        
        while (y < h && refData.data[pos] > 50 && tgtData.data[pos] === tR && tgtData.data[pos+1] === tG && tgtData.data[pos+2] === tB) {
            tgtData.data[pos] = fillColor.r;
            tgtData.data[pos+1] = fillColor.g;
            tgtData.data[pos+2] = fillColor.b;
            tgtData.data[pos+3] = fillColor.a;
            
            if (x > 0) {
                const l = pos - 4;
                if (refData.data[l] > 50 && tgtData.data[l] === tR && tgtData.data[l+1] === tG && tgtData.data[l+2] === tB) {
                    if (!reachL) { stack.push([x - 1, y]); reachL = true; }
                } else if (reachL) reachL = false;
            }
            if (x < w - 1) {
                const r = pos + 4;
                if (refData.data[r] > 50 && tgtData.data[r] === tR && tgtData.data[r+1] === tG && tgtData.data[r+2] === tB) {
                    if (!reachR) { stack.push([x + 1, y]); reachR = true; }
                } else if (reachR) reachR = false;
            }
            y++; pos += w * 4;
        }
    }
    ctxColor.putImageData(tgtData, 0, 0);
    return true; 
}

// Inicializador
window.onload = init;
