import { StyleSheet, Text, View, Pressable, TextInput, ScrollView, Alert, ActivityIndicator } from 'react-native';
import React, { useState } from 'react';
import { AntDesign } from '@expo/vector-icons';
import { useCalendar } from './CalendarContext';
import { importCalendarApi } from './api';

const COLORS = [
   '#808080', // Gray
    '#4F46E5', // Purple
    '#3B82F6', // Blue
    '#10B981', // Green
    '#F59E0B', // Orange
    '#EF4444', // Red
    '#EC4899', // Pink
    '#8B5CF6', // Violet
];


export default function CreateCalendarScreen({navigation, route}){

    const [calendarName, setCalendarName] = useState('');
    const [selectedColor, setSelectedColor] = useState('#4f46e5');

    const [showImport, setShowImport] = useState(false);
    const [icsUrl, setIcsUrl] = useState('');
    const [importing, setImporting] = useState(false);

    const { addCalendar } = useCalendar();

    const handleCreateCalendar = async () => {
        const trimmedName = calendarName.trim();

        if(!trimmedName){
            Alert.alert(
                'Missing Calendar Name',
                'Please enter a name for your calendar.'
            );
            return;
        }

        try {
            await addCalendar({
                id: `calendar-${Date.now()}`,
                name: trimmedName,
                color: selectedColor,
                type: 'personal',
            });

            navigation.goBack();
        } catch (error) {
            Alert.alert('Could Not Create Calendar', error.message || 'Please try again.');
        }
    };

    const handleImportCalendar = async () => {
        const trimmedUrl = icsUrl.trim();

        if(!trimmedUrl) {
            Alert.alert(
                'Missing Calendar URL',
                'Please enter your external calendar URL.'
            );
            return;
        }

        const lowerUrl = trimmedUrl.toLowerCase();
        const hasValidProtocol =
            lowerUrl.startsWith('https://') ||
            lowerUrl.startsWith('http://') ||
            lowerUrl.startsWith('webcal://');

        if (!hasValidProtocol) {
            Alert.alert(
                'Invalid Calendar URL',
                'Please enter a valid calendar URL starting with https://, http://, or webcal://'
            );
            return;
        }

        let parsedUrl;
        try {
            // Normalize webcal:// to https:// so URL parser handles hostname and pathname consistently across JS engines
            const urlToParse = lowerUrl.startsWith('webcal://')
                ? 'https://' + trimmedUrl.slice(9)
                : trimmedUrl;
            parsedUrl = new URL(urlToParse);
        } catch {
            Alert.alert(
                'Invalid Calendar URL',
                'Please enter a valid calendar URL.'
            );
            return;
        }

        if(
            !parsedUrl.hostname ||
            parsedUrl.username ||
            parsedUrl.password
        ) {
            Alert.alert(
                'Invalid Calendar URL',
                'Please enter a valid calendar URL without credentials.',
            );
            return;
        }

        if (importing) return;

        setImporting(true);

        try {
            const importedName =
                calendarName.trim() ||
                decodeURIComponent(
                    parsedUrl.pathname.split('/').filter(Boolean).pop() || ''
                ).replace(/\.ics$/i, '') ||
                'Imported Calendar';

            await importCalendarApi({
                url: trimmedUrl,
                name: importedName,
                color: selectedColor,
            });

            Alert.alert(
                'Calendar Imported',
                'Your external calendar was imported successfully.',
                [
                    {
                        text: 'OK',
                        onPress: () => navigation.goBack(),
                    },
                ]
            );
        } catch (error) {
            Alert.alert(
                'Could Not Import Calendar',
                error.message ||
                    'Please check the URL and try again.'
            );
        } finally {
            setImporting(false);
        }
    };

    return(
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
        >
            <View style={styles.header}>
                <Pressable
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <AntDesign name="arrow-left" size={24} color="#222"/>
                </Pressable>

                <Text style={styles.headerTitle}>
                    Create Calendar
                </Text>

                <View style={styles.headerSpacer}/>
            </View>

            <View style={styles.section}>
                <Text style={styles.label}>
                    Calendar Name *
                </Text>

                <TextInput
                    style={styles.input}
                    placeholder="e.g Classes, Work, Personal"
                    placeholderTextColor="#9ca3af"
                    value={calendarName}
                    onChangeText={setCalendarName}
                    maxLength={40}
                    returnKeyType='done'
                />
            </View>

            <View style={styles.section}>
                <Text style={styles.label}>Calendar Color</Text>

                <Text style={styles.helperText}>
                    Choose a color to distinguish this calendar
                </Text>

                <View style={styles.colorContainer}>
                    {COLORS.map((color) => {
                        const isSelected = selectedColor === color;

                        return (
                            <Pressable
                                key={color}
                                style={[
                                    styles.colorOption,
                                    {backgroundColor: color},
                                ]}
                                onPress={() => setSelectedColor(color)}
                                accessibilityRole='radio'
                                accessibilityState={{
                                    selected: isSelected,
                                }}
                                accessibilityLabel={`Select ${color} calendar color`}
                            >
                                {isSelected && (
                                    <AntDesign
                                        name="check"
                                        size={20}
                                        color="#ffffff"
                                    />
                                )}
                            </Pressable>
                        );
                    })}
                </View>
            </View>

            <View style={styles.importSection}>
                    <Pressable
                        style={styles.importToggleButton}
                        onPress={() => setShowImport(!showImport)}
                        accessibilityRole='button'
                        accessibilityState={{expanded: showImport}}
                    >
                        <AntDesign
                            name="cloud-download"
                            size={20}
                            color="#4f46e5"
                        />

                        <Text style={styles.importToggleText}>
                            Import External Calendar
                        </Text>

                        <AntDesign
                            name={showImport ? 'up' : 'down'}
                            size={16}
                            color="#4f46e5"
                        />
                    </Pressable>

                    {showImport && (
                        <View style={styles.importPanel}>
                            <Text style={styles.importDescription}>
                                Paste your calendar's ICS or Webcal URL
                                to import its events into SmartCalendar
                            </Text>

                            <Text style={styles.label}>
                                Calendar URL (HTTPS or Webcal) *
                            </Text>

                            <TextInput
                                style={styles.input}
                                placeholder='https:// or webcal://...'
                                placeholderTextColor="#9ca3af"
                                value={icsUrl}
                                onChangeText={setIcsUrl}
                                autoCapitalize='none'
                                autoCorrect={false}
                                keyboardType='url'
                                inputMode='url'
                                returnKeyType='done'
                                editable={!importing}
                            />

                            <Pressable
                                style={[
                                    styles.importButton,
                                    importing && styles.disabledButton,
                                ]}
                                onPress={handleImportCalendar}
                                disabled={importing}
                            >
                                {importing ? (
                                    <ActivityIndicator color="#fff"/>
                                ) : (
                                    <AntDesign
                                        name='download'
                                        size={18}
                                        color="#fff"
                                    />
                                )}

                                <Text style={styles.importButtonText}>
                                    {importing
                                        ? 'Importing...'
                                        : 'Import Calendar'}
                                </Text>
                            </Pressable>
                        </View>
                    )}
            </View>

            <View style={styles.actions}>
                <Pressable
                    style={styles.cancelButton}
                    onPress={() => navigation.goBack()}
                >
                    <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>

                <Pressable
                    style={styles.createButton}
                    onPress={handleCreateCalendar}
                >
                    <AntDesign name="plus" size={18} color="#ffffff"/>

                    <Text style={styles.createText}>Create Calendar</Text>
                </Pressable>
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },

  content: {
    padding: 20,
    paddingBottom: 40,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 35,
    marginTop: 15,
  },

  backButton: {
    width: 40, 
    height: 40,
    justifyContent: 'center',
  },

  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: "#222",
  },

  headerSpacer: {
    width: 40,
  },

  section: {
    marginBottom: 28,
  },
  
  label: {
    fontSize: 16,
    fontWeight: '700',
    color: '#222',
    marginBottom: 10,
  },

  input: {
    borderWidth: 1,
    borderColor: "d1d5db",
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 14,
    fontSize: 16,
    color: '#222',
    backgroundColor: '#fff',
    marginBottom: 8,
  },

  helperText: {
    fontsize: 14,
    color: '#6b7280',
    marginBottom: 15, 
  },

  colorContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 15,
    marginTop: 5,
  },

  colorOption: {
    width: 22,
    height: 22,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },

  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
  },

  cancelButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d1d5db',
  },

  cancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#374151',
  },

  createButton: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 12,
    backgroundColor: '#4f46e5',
  },

  createText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },

  importSection: {
    marginBottom: 28,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    overflow: 'hidden',
  },

  importToggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 16,
    backgroundColor: '#f9fafb',
  },

  importPanel: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },

  importDescription: {
    fontSize: 14,
    lineHeight: 20,
    color: '#4b5563',
    marginBottom: 20,
  },

  importButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#4f46e5',
  },

  disabledButton: {
    opacity: .6,
  },
  
  importButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },
});