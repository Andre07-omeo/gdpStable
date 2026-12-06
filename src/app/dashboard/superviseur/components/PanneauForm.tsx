'use client';
import { gdpGlobalFetch } from '@/lib/gdpGlobalCache';

import { gdpReferenceFetch } from '@/lib/gdpLocalCache';


export const dynamic = 'force-dynamic';

// src/app/dashboard/superviseur/components/PanneauForm.tsx
import { useState, useEffect, useCallback } from 'react';
import {
    X, Plus, Trash2, Save, Loader2,
    ChevronRight, ChevronLeft, Layout, Ruler
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { SimpleLocationSelector } from '@/components/locations/SimpleLocationSelector';
import { LocationPickerSimple } from '@/components/locations/LocationPicker';

interface PanneauFormProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (data: any) => void;
    user: any;
    panneauToEdit?: any | null;
}

interface TypeFace {
    id_type_face: number;
    libelle: string;
    hauteur_cm: number;
    largeur_cm: number;
    est_scroller: number;
}

interface Face {
    id: number;
    id_face?: number;
    type_face_id: number;
    libelle: string;
    orientation: string;
}

export default function PanneauForm({
    isOpen,
    onClose,
    onSave,
    user,
    panneauToEdit = null,
}: PanneauFormProps) {
    const [step, setStep] = useState(1);
    const [position, setPosition] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isMobile, setIsMobile] = useState(false);

    const isEditMode = !!panneauToEdit;
    const [typesFace, setTypesFace] = useState<TypeFace[]>([]);

    const [location, setLocation] = useState({
        paysId: undefined as number | undefined,
        provinceId: undefined as number | undefined,
        villeId: undefined as number | undefined,
        communeId: undefined as number | undefined,
    });

    const [formData, setFormData] = useState({
        nom: '',
        pays_id: '',
        province_id: '',
        ville_id: '',
        commune_id: '',
        adresse_manuelle: '',
        latitude: '',
        longitude: '',
        hauteur: '',
        largeur: '',
    });

    const [faces, setFaces] = useState<Face[]>([
        { id: Date.now(), type_face_id: 1, libelle: '', orientation: '' }
    ]);

    const [errors, setErrors] = useState<{ [key: string]: string }>({});
    const [faceCounter, setFaceCounter] = useState(1);

    const loadTypesFace = async () => {
        try {
            const res = await gdpGlobalFetch('/api/type-face');
            if (res.ok) {
                const data = await res.json();
                setTypesFace(data);
                return data;
            }
        } catch (error) {
            console.error('Erreur chargement types face:', error);
        }
        return [];
    };

    useEffect(() => {
        if (!isOpen) return;

        setStep(1);

        const init = async () => {
            const isMobileDevice = /android|webos|iphone|ipad|ipod|blackberry|windows phone/i.test(navigator.userAgent);
            setIsMobile(isMobileDevice);

            const loadedTypes = await loadTypesFace();
            setErrors({});
            setFaceCounter(1);

            if (isEditMode && panneauToEdit) {
                const p = panneauToEdit.data || panneauToEdit;

                let hauteurVal = p.hauteur != null ? String(p.hauteur) : '';
                let largeurVal = p.largeur != null ? String(p.largeur) : '';
                if ((!hauteurVal || !largeurVal) && p.dimension) {
                    const match = String(p.dimension).match(/([\d.]+)\s*[xX×]\s*([\d.]+)/);
                    if (match) {
                        hauteurVal = hauteurVal || match[1];
                        largeurVal = largeurVal || match[2];
                    }
                }

                setFormData({
                    nom: p.nom || '',
                    pays_id: p.pays_id?.toString() || '',
                    province_id: p.province_id?.toString() || '',
                    ville_id: p.ville_id?.toString() || '',
                    commune_id: p.commune_id?.toString() || '',
                    adresse_manuelle: p.adresse || '',
                    latitude: p.latitude != null ? String(p.latitude) : '',
                    longitude: p.longitude != null ? String(p.longitude) : '',
                    hauteur: hauteurVal,
                    largeur: largeurVal,
                });

                setLocation({
                    paysId: p.pays_id || undefined,
                    provinceId: p.province_id || undefined,
                    villeId: p.ville_id || undefined,
                    communeId: p.commune_id || undefined,
                });

                if (p.latitude != null && p.longitude != null &&
                    !isNaN(parseFloat(p.latitude)) && !isNaN(parseFloat(p.longitude))) {
                    setPosition({
                        lat: parseFloat(p.latitude),
                        lng: parseFloat(p.longitude),
                        accuracy: p.precision_gps || 0,
                    });
                } else {
                    setPosition(null);
                }

                if (Array.isArray(p.faces) && p.faces.length > 0) {
                    setFaces(
                        p.faces.map((f: any, idx: number) => ({
                            id: f.id_face || Date.now() + idx,
                            id_face: f.id_face,
                            type_face_id: f.id_type_face || f.type_face_id,
                            libelle: f.libelle || f.type_face_libelle || '',
                            orientation: f.orientation || '',
                        }))
                    );
                } else {
                    setFaces([{
                        id: Date.now(),
                        type_face_id: loadedTypes[0]?.id_type_face || 1,
                        libelle: loadedTypes[0]?.libelle || '',
                        orientation: '',
                    }]);
                }
            } else {
                setPosition(null);
                setLocation({ paysId: undefined, provinceId: undefined, villeId: undefined, communeId: undefined });
                setFormData({
                    nom: '', pays_id: '', province_id: '', ville_id: '', commune_id: '',
                    adresse_manuelle: '', latitude: '', longitude: '', hauteur: '', largeur: '',
                });
                setFaces([{
                    id: Date.now(),
                    type_face_id: loadedTypes[0]?.id_type_face || 1,
                    libelle: loadedTypes[0]?.libelle || '',
                    orientation: '',
                }]);
            }
        };

        init();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, panneauToEdit]);

    // GDP_LOCATION_LOOP_FIX_V1

    const handleLocationChange = useCallback((selection: any) => {

        const normalizeId = (value: unknown): number | undefined => {

            const id = Number(value);

            return Number.isSafeInteger(id) && id > 0
                ? id
                : undefined;
        };

        const next = {
            paysId: normalizeId(selection?.paysId),
            provinceId: normalizeId(selection?.provinceId),
            villeId: normalizeId(selection?.villeId),
            communeId: normalizeId(selection?.communeId),
        };

        setLocation(previous => {

            if (
                previous.paysId === next.paysId &&
                previous.provinceId === next.provinceId &&
                previous.villeId === next.villeId &&
                previous.communeId === next.communeId
            ) {

                return previous;
            }

            return next;
        });

        setFormData(previous => {

            const pays_id = next.paysId?.toString() || '';
            const province_id = next.provinceId?.toString() || '';
            const ville_id = next.villeId?.toString() || '';
            const commune_id = next.communeId?.toString() || '';

            if (
                previous.pays_id === pays_id &&
                previous.province_id === province_id &&
                previous.ville_id === ville_id &&
                previous.commune_id === commune_id
            ) {

                return previous;
            }

            return {
                ...previous,
                pays_id,
                province_id,
                ville_id,
                commune_id,
            };
        });

    }, []);

    const handlePositionChange = useCallback((
        newPosition: {
            lat: number;
            lng: number;
            accuracy: number;
        } | null
    ) => {

        setPosition(previous => {

            if (!previous && !newPosition) {
                return previous;
            }

            if (
                previous &&
                newPosition &&
                previous.lat === newPosition.lat &&
                previous.lng === newPosition.lng &&
                previous.accuracy === newPosition.accuracy
            ) {

                return previous;
            }

            return newPosition;
        });

        setFormData(previous => {

            const latitude =
                newPosition
                    ? newPosition.lat.toString()
                    : '';

            const longitude =
                newPosition
                    ? newPosition.lng.toString()
                    : '';

            if (
                previous.latitude === latitude &&
                previous.longitude === longitude
            ) {

                return previous;
            }

            return {
                ...previous,
                latitude,
                longitude,
            };
        });

    }, []);

    const addFace = () => {
        setFaceCounter(prev => prev + 1);
        const defaultType = typesFace.length > 0 ? typesFace[0] : { id_type_face: 1, libelle: '' };
        setFaces([...faces, {
            id: Date.now() + faceCounter,
            type_face_id: defaultType.id_type_face,
            libelle: defaultType.libelle,
            orientation: '',
        }]);
    };

    const removeFace = (index: number) => {
        if (faces.length <= 1) return;
        setFaces(faces.filter((_, i) => i !== index));
    };

    const updateFace = (index: number, field: keyof Face, value: any) => {
        const newFaces = [...faces];
        if (field === 'type_face_id') {
            const selectedType = typesFace.find(t => t.id_type_face === value);
            if (selectedType) {
                newFaces[index] = {
                    ...newFaces[index],
                    type_face_id: selectedType.id_type_face,
                    libelle: selectedType.libelle,
                };
            }
        } else {
            newFaces[index] = { ...newFaces[index], [field]: value };
        }
        setFaces(newFaces);
    };

    const validateForm = () => {
        const newErrors: { [key: string]: string } = {};

        if (!formData.nom.trim()) newErrors.nom = 'Le nom est requis';
        if (!formData.pays_id) newErrors.pays = 'Le pays est requis';
        if (!formData.province_id) newErrors.province = 'La province est requise';
        if (!formData.ville_id) newErrors.ville = 'La ville est requise';
        if (!formData.commune_id) newErrors.commune = 'La commune est requise';

        const latFilled = formData.latitude.trim() !== '';
        const lngFilled = formData.longitude.trim() !== '';
        if (latFilled !== lngFilled) {
            newErrors.position = 'Remplissez latitude ET longitude, ou laissez les deux vides';
        } else if (latFilled && lngFilled) {
            if (isNaN(parseFloat(formData.latitude)) || isNaN(parseFloat(formData.longitude))) {
                newErrors.position = 'Latitude et longitude doivent être des nombres';
            }
        }

        faces.forEach((face, index) => {
            if (!face.type_face_id) newErrors[`face_${index}_type`] = 'Type requis';
            if (!face.orientation.trim()) newErrors[`face_${index}_orientation`] = 'Sens requis';
        });

        const hFilled = formData.hauteur.trim() !== '';
        const lFilled = formData.largeur.trim() !== '';
        if (hFilled && isNaN(parseFloat(formData.hauteur))) {
            newErrors.hauteur = 'Hauteur invalide';
        }
        if (lFilled && isNaN(parseFloat(formData.largeur))) {
            newErrors.largeur = 'Largeur invalide';
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async () => {
        if (!validateForm()) {
            setStep(1);
            const errorMessages = Object.values(errors).join('\n');
            alert(`⚠️ Veuillez corriger les erreurs:\n${errorMessages}`);
            return;
        }

        setIsSubmitting(true);
        try {
            const paysId = parseInt(formData.pays_id);
            const provinceId = parseInt(formData.province_id);
            const villeId = parseInt(formData.ville_id);
            const communeId = parseInt(formData.commune_id);

            if (!paysId || !provinceId || !villeId || !communeId) {
                alert('⚠️ Veuillez sélectionner un pays, une province, une ville et un tronçons');
                setIsSubmitting(false);
                return;
            }

            const lat = formData.latitude.trim() !== '' ? parseFloat(formData.latitude) : null;
            const lng = formData.longitude.trim() !== '' ? parseFloat(formData.longitude) : null;
            const hauteurVal = formData.hauteur.trim() !== '' ? parseFloat(formData.hauteur) : null;
            const largeurVal = formData.largeur.trim() !== '' ? parseFloat(formData.largeur) : null;

            let dimensionFinal: string | null = null;
            if (hauteurVal != null && largeurVal != null) dimensionFinal = `${hauteurVal} X ${largeurVal}`;
            else if (hauteurVal != null) dimensionFinal = `${hauteurVal} X ?`;
            else if (largeurVal != null) dimensionFinal = `? X ${largeurVal}`;

            const data: any = {
                nom: formData.nom,
                adresse: formData.adresse_manuelle || '',
                latitude: lat,
                longitude: lng,
                pays_id: paysId,
                province_id: provinceId,
                ville_id: villeId,
                commune_id: communeId,
                hauteur: hauteurVal,
                largeur: largeurVal,
                dimension: dimensionFinal,
                faces: faces.map(f => ({
                    id_face: f.id_face || null,
                    type_face_id: f.type_face_id,
                    libelle: f.libelle,
                    orientation: f.orientation,
                })),
                created_by: user?.id_user || user?.id,
                precision_gps: position?.accuracy || 0,
            };

            const url = isEditMode
                ? `/api/panneaux/${panneauToEdit.id_panneau}`
                : '/api/panneaux/enregistrer';
            const method = isEditMode ? 'PUT' : 'POST';

            const res = await gdpGlobalFetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });

            const result = await res.json();
            if (res.ok) {
                alert(`✅ Panneau ${isEditMode ? 'modifié' : 'enregistré'} avec succès !`);
                onSave(result);
                onClose();
            } else {
                alert('❌ Erreur: ' + (result.error || 'Erreur inconnue'));
            }
        } catch (error) {
            console.error('❌ Erreur:', error);
            alert('❌ Erreur lors de l\'enregistrement');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
        >
            <motion.div
                initial={{ scale: 0.9, opacity: 0, y: 30 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.9, opacity: 0, y: 30 }}
                transition={{ type: "spring", damping: 25, stiffness: 300 }}
                onClick={(e: React.MouseEvent<HTMLDivElement>) => e.stopPropagation()}
                className="relative w-full max-w-2xl max-h-[92vh] bg-white rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col"
            >
                {/* Header */}
                <div className="bg-gradient-to-r from-blue-900 via-blue-800 to-blue-900 p-4 sm:p-5 flex-shrink-0">
                    <div className="flex justify-between items-start">
                        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                            <motion.div
                                initial={{ rotate: -180, scale: 0 }}
                                animate={{ rotate: 0, scale: 1 }}
                                transition={{ type: "spring", damping: 15, stiffness: 200 }}
                                className="w-10 h-10 sm:w-11 sm:h-11 bg-amber-400/20 rounded-xl flex items-center justify-center shrink-0"
                            >
                                <Layout size={20} className="sm:w-5 sm:h-5 text-amber-400" />
                            </motion.div>
                            <div className="min-w-0">
                                <h2 className="text-lg sm:text-xl font-black text-white tracking-tighter truncate">
                                    {isEditMode ? 'Modifier' : 'Nouveau'}{' '}
                                    <span className="text-amber-400">Panneau</span>
                                </h2>
                                <p className="text-[11px] sm:text-xs text-blue-300 truncate">
                                    Étape {step}/2 • {step === 1 ? '📍 Localisation' : '📐 Faces'}
                                </p>
                            </div>
                        </div>
                        <motion.button
                            whileHover={{ scale: 1.1, rotate: 90 }}
                            whileTap={{ scale: 0.9 }}
                            onClick={onClose}
                            className="p-2 bg-white/10 hover:bg-red-500/80 rounded-lg transition-all text-white shrink-0"
                        >
                            <X size={18} />
                        </motion.button>
                    </div>
                    <div className="mt-3 sm:mt-4 flex gap-1.5">
                        {[1, 2].map((s) => (
                            <motion.div
                                key={s}
                                initial={{ width: 0 }}
                                animate={{ width: s <= step ? '100%' : '0%' }}
                                transition={{ duration: 0.5 }}
                                className={`flex-1 h-1.5 rounded-full transition-all duration-500 ${s <= step ? 'bg-amber-400' : 'bg-white/20'}`}
                            />
                        ))}
                    </div>
                </div>

                {/* Contenu */}
                <div className="flex-1 overflow-y-auto p-3 sm:p-5 bg-gray-50/80">
                    <AnimatePresence mode="wait">
                        {step === 1 && (
                            <motion.div
                                key="step1"
                                initial={{ opacity: 0, x: 30 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -30 }}
                                transition={{ type: "spring", damping: 20, stiffness: 300 }}
                                className="space-y-3 sm:space-y-4"
                            >
                                {/* GPS */}
                                <div>
                                    <LocationPickerSimple
                                        initialPosition={position}
                                        onPositionChange={handlePositionChange}
                                    />
                                    <p className="text-[10px] sm:text-xs text-gray-400 mt-1">
                                        💡 GPS optionnel
                                    </p>
                                </div>

                                {/* Nom */}
                                <div>
                                    <label className="text-xs sm:text-sm font-bold text-gray-700 block mb-1">
                                        Nom du panneau *
                                        {errors.nom && <span className="text-red-500 ml-2 text-xs">{errors.nom}</span>}
                                    </label>
                                    <input
                                        type="text"
                                        className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-white rounded-xl border-2 border-gray-200 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-400 transition uppercase font-medium text-sm"
                                        placeholder="Ex: Panneau Central Gombe"
                                        value={formData.nom}
                                        onChange={(e) => setFormData({ ...formData, nom: e.target.value.toUpperCase() })}
                                    />
                                </div>

                                {/* Localisation */}
                                <div>
                                    <SimpleLocationSelector
                                        value={location}
                                        onChange={handleLocationChange}
                                    />
                                </div>

                                {/* Référence */}
                                <div>
                                    <label className="text-xs sm:text-sm font-bold text-gray-700 block mb-1">
                                        Référencé (optionnel)
                                    </label>
                                    <input
                                        type="text"
                                        className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-white rounded-xl border-2 border-gray-200 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-400 transition text-sm"
                                        placeholder="Ex: Avenue Lumumba, N°15"
                                        value={formData.adresse_manuelle}
                                        onChange={(e) => setFormData({ ...formData, adresse_manuelle: e.target.value })}
                                    />
                                </div>

                                {/* Dimension */}
                                <div>
                                    <label className="text-xs sm:text-sm font-bold text-gray-700 block mb-1">
                                        <Ruler size={14} className="inline mr-1 text-blue-500" />
                                        Dimension du panneau
                                    </label>
                                    <div className="flex items-center gap-2 sm:gap-3">
                                        <div className="flex-1">
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-white rounded-xl border-2 border-gray-200 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-400 transition text-sm text-center font-bold"
                                                placeholder="Hauteur"
                                                value={formData.hauteur}
                                                onChange={(e) => setFormData({ ...formData, hauteur: e.target.value })}
                                            />
                                            <p className="text-[10px] text-gray-400 mt-1 text-center">Hauteur (m)</p>
                                        </div>
                                        <span className="text-xl font-bold text-gray-400 pb-5">×</span>
                                        <div className="flex-1">
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                className="w-full px-3 sm:px-4 py-2.5 sm:py-3 bg-white rounded-xl border-2 border-gray-200 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-400 transition text-sm text-center font-bold"
                                                placeholder="Largeur"
                                                value={formData.largeur}
                                                onChange={(e) => setFormData({ ...formData, largeur: e.target.value })}
                                            />
                                            <p className="text-[10px] text-gray-400 mt-1 text-center">Largeur (m)</p>
                                        </div>
                                    </div>
                                </div>

                                {/* Suivant */}
                                <button
                                    onClick={() => setStep(2)}
                                    className="w-full py-3 sm:py-3.5 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl font-bold hover:shadow-lg transition-all flex items-center justify-center gap-2 text-sm sm:text-base"
                                >
                                    Suivant <ChevronRight size={18} />
                                </button>
                            </motion.div>
                        )}

                        {step === 2 && (
                            <motion.div
                                key="step2"
                                initial={{ opacity: 0, x: 30 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -30 }}
                                transition={{ type: "spring", damping: 20, stiffness: 300 }}
                                className="space-y-3 sm:space-y-4"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center shrink-0">
                                            <Layout size={16} className="text-blue-600" />
                                        </div>
                                        <h3 className="text-sm sm:text-base font-bold text-gray-800 truncate">
                                            Faces ({faces.length})
                                        </h3>
                                    </div>
                                    <button
                                        onClick={addFace}
                                        className="px-3 py-1.5 sm:px-4 sm:py-2 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white rounded-lg font-bold hover:shadow-lg transition-all flex items-center gap-1.5 text-xs sm:text-sm shrink-0"
                                    >
                                        <Plus size={14} /> Ajouter
                                    </button>
                                </div>

                                <div className="space-y-2 sm:space-y-3">
                                    <AnimatePresence>
                                        {faces.map((face, index) => (
                                            <motion.div
                                                key={face.id}
                                                initial={{ opacity: 0, y: -20 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                exit={{ opacity: 0, y: -20 }}
                                                className="bg-white rounded-xl border-2 border-blue-100 p-3 shadow-sm"
                                            >
                                                <div className="flex items-center justify-between mb-2">
                                                    <h4 className="font-bold text-gray-700 flex items-center gap-1.5 text-xs sm:text-sm">
                                                        <span className="w-6 h-6 bg-blue-100 rounded-md flex items-center justify-center text-[10px] text-blue-600 font-bold">
                                                            {index + 1}
                                                        </span>
                                                        Face #{index + 1}
                                                    </h4>
                                                    {faces.length > 1 && (
                                                        <button
                                                            onClick={() => removeFace(index)}
                                                            className="p-1 bg-red-50 text-red-600 hover:bg-red-100 rounded-md transition"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    <div>
                                                        <label className="text-[10px] font-bold text-gray-500 block mb-1">Type *</label>
                                                        <select
                                                            className="w-full px-2.5 py-2 bg-gray-50 rounded-lg border border-gray-200 outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400 transition text-xs"
                                                            value={face.type_face_id}
                                                            onChange={(e) => updateFace(index, 'type_face_id', parseInt(e.target.value))}
                                                        >
                                                            {typesFace.map((type) => (
                                                                <option key={type.id_type_face} value={type.id_type_face}>
                                                                    {type.libelle}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                    <div>
                                                        <label className="text-[10px] font-bold text-gray-500 block mb-1">Sens *</label>
                                                        <input
                                                            type="text"
                                                            className="w-full px-2.5 py-2 bg-gray-50 rounded-lg border border-gray-200 outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400 transition uppercase text-xs"
                                                            placeholder="NORD, SUD..."
                                                            value={face.orientation}
                                                            onChange={(e) => updateFace(index, 'orientation', e.target.value.toUpperCase())}
                                                        />
                                                    </div>
                                                </div>
                                            </motion.div>
                                        ))}
                                    </AnimatePresence>
                                </div>

                                <div className="bg-gradient-to-r from-blue-50 to-emerald-50 rounded-xl border border-blue-100 p-2.5 sm:p-3">
                                    <p className="text-[11px] sm:text-xs text-gray-600">
                                        <span className="font-bold">Total :</span> {faces.length} face(s)
                                    </p>
                                    {position && (
                                        <p className="text-[10px] font-mono text-gray-500 mt-0.5">
                                            📍 {position.lat.toFixed(4)}, {position.lng.toFixed(4)}
                                        </p>
                                    )}
                                    {(formData.hauteur || formData.largeur) && (
                                        <p className="text-[10px] font-mono text-gray-500 mt-0.5">
                                            📐 {formData.hauteur || '?'} × {formData.largeur || '?'} m
                                        </p>
                                    )}
                                </div>

                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setStep(1)}
                                        className="flex-1 py-2.5 sm:py-3 bg-gray-200 text-gray-700 rounded-xl font-bold hover:bg-gray-300 transition-all flex items-center justify-center gap-1.5 text-xs sm:text-sm"
                                    >
                                        <ChevronLeft size={16} /> Retour
                                    </button>
                                    <button
                                        onClick={handleSubmit}
                                        disabled={isSubmitting}
                                        className={`flex-1 py-2.5 sm:py-3 rounded-xl font-bold transition-all flex items-center justify-center gap-1.5 text-xs sm:text-sm ${
                                            isSubmitting
                                                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                                : 'bg-gradient-to-r from-emerald-600 to-emerald-700 text-white hover:shadow-lg'
                                        }`}
                                    >
                                        {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                                        {isSubmitting ? '...' : isEditMode ? 'Mettre à jour' : 'Enregistrer'}
                                    </button>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </motion.div>
        </motion.div>
    );
}