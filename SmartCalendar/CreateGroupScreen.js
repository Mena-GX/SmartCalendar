import { StyleSheet, Text, View, Pressable, Alert, ScrollView, TextInput } from 'react-native';
import React, {useState} from 'react';
import { Ionicons } from '@expo/vector-icons';

const getTimeStamp = () => new Date().toISOString();

export default function CreateGroupScreen({navigation, route}){

    const [initialValues] = useState(() => ({
        name: '',
        description: '',
    }));

    const [name, setName] = useState(initialValues.name);
    const [description, setDescription] = useState(initialValues.description);
    const [isSaving, setIsSaving] = useState(false);
    const isSaveEnabled = name.trim().length > 0 && !isSaving;
    const hasChanges = name !== initialValues.name || description !== initialValues.description;

    const handleBack = () => {
        if (!hasChanges) {
            navigation.goBack();
            return;
        }

        Alert.alert(
            'Discard Group?',
            'You have unsaved changes. Are you sure you want to leave?',
            [
                {
                    text: 'Keep Editing',
                    style: 'cancel',
                },
                {
                    text: 'Discard',
                    style: 'destructive',
                    onPress: () => navigation.goBack(),
                }
            ]
        );
    };

    const handleCreateGroup = async () => {
        if (!isSaveEnabled) return;

        const trimmedName = name.trim();

        if(!trimmedName) {
            Alert.alert(
                'Missing Group Name',
                'Please enter a name for your group.'
            );
            return;
        }

        if (trimmedName.length > 100){
            Alert.alert(
                'Invalid Group Name',
                'Group names cannot exceed 100 characters.'
            );
            return;
        }

        try{
            setIsSaving(true);

            const newGroup = {
                id: Date.now().toString(),

                //replace with the authenticated user's UUID later
                owner_id: route?.params?.userId ?? null,

                name: trimmedName,
                description: description.trim(),
                createdAt: getTimeStamp(),

                //group images and members not implemented yet
                image: null,
                members: [],
            };

            console.log('Group created: ', newGroup);

            // navigation.navigate({
            //     name: 'GroupsScreen',
            //     params: {
            //         newGroup,
            //     },
            //     merge: true,
            // });

            navigation.navigate('MainTabs', {
                screen: 'Groups',
                params: {
                    newGroup
                },
            });

            // navigation.navigate({
            //     name: 'MainTabs',
            //     params: {
            //         screen: 'Groups',
            //         params: {
            //             newGroup
            //         },
            //     },
            // });
            
        } catch (error) {
            console.error('Failed to create group:', error);

            Alert.alert(
                'Error',
                'Could not create your group. Please try again.'
            );
        } finally {
            setIsSaving(false);
        }
    };

    return(
        <View style={styles.container}>

            <View style={styles.header}>

                <Pressable
                    onPress={handleBack}
                    style={styles.backButton}
                    accessibilityRole='button'
                    accessibilityLabel='Go Back'
                >
                    <Ionicons name="arrow-back" size={24} color="#333333"/>
                </Pressable>

                <Text style={styles.headerTitle}>
                    Create Group
                </Text>

                <View style={styles.headerSpacer}/>
            </View>

            <ScrollView
                style={{flex: 1}}
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                automaticallyAdjustKeyboardInsets
            >
                <Text style={styles.label}>
                    Group Name
                    <Text style={styles.required}> *</Text>
                </Text>

                <TextInput
                    style={styles.input}
                    placeholder='Enter group name'
                    placeholderTextColor='#888888'
                    value={name}
                    onChangeText={setName}
                    maxLength={100}
                    autoCapitalize='words'
                    returnKeyType='next'
                />

                <Text style={styles.helperText}>
                    Give your group a name that describes its purpose.
                </Text>

                <Text style={styles.label}>
                    Description (Optional)
                </Text>

                <TextInput
                    style={[styles.input, styles.description]}
                    placeholder='What is this group for?'
                    placeholderTextColor='#888888'
                    multiline
                    textAlignVertical='top'
                    value={description}
                    onChangeText={setDescription}
                    autoCorrect
                    spellCheck
                    maxLength={1000}
                />

                <Text style={styles.characterCount}>
                    {description.length}/1000
                </Text>

                <View style={styles.infoContainer}>
                    <Ionicons name='people-outline' size={22} color='#3c74cf'/>

                    <Text style={styles.infoText}>
                        You can add group members and manage invitations when
                        those features become available.
                    </Text>
                </View>

                <Pressable
                    style={[
                        styles.createButton,
                        !isSaveEnabled && styles.createButtonDisabled
                    ]}
                    onPress={handleCreateGroup}
                    disabled={!isSaveEnabled}
                    accessibilityRole='button'
                    accessibilityState={{
                        disabled: !isSaveEnabled,
                    }}
                >
                    <Text
                        style={[
                            styles.createButtonText,
                            !isSaveEnabled && styles.createButtonTextDisabled
                        ]}
                    >
                        {isSaving ? 'Creating Group...' : 'Create Group'}
                    </Text>
                </Pressable>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },

  header: {
    paddingTop: 54,
    paddingBottom: 16,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e5e5',
  },

  backButton: {
    width: 36,
    height: 36,
    justifyContent: 'center',
  },

  headerTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: '#222222',
  },

  headerSpacer: {
    width: 36,
  },

  content: {
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 60,
  },

  label: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333333',
    marginBottom: 9,
    marginTop: 16,
  },

  required: {
    color: '#777777',
  },

  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 16,
    color: '#222222',
    backgroundColor: '#ffffff',
  },

  helperText: {
    fontSize: 12,
    color: '#777777',
    marginTop: 7,
  },

  description: {
    height: 130,
    paddingTop: 13,
  },

  characterCount: {
    textAlign: 'right',
    fontSize: 12,
    color: '#888888',
    marginTop: 6,
  },

  infoContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#f0f5ff',
    padding: 14,
    borderRadius: 10,
    marginTop: 26,
    gap: 10,
  },

  infoText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: '#444444',
  },

  createButton: {
    backgroundColor: '#3c74cf',
    borderRadius: 11,
    alignItems: 'center',
    paddingVertical: 16,
    marginTop: 30,
  },

  createButtonDisabled: {
    backgroundColor: '#d3d3d3',
  },

  createButtonText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 16,
  },

  createButtonTextDisabled: {
    color: '#777777',
  },
});