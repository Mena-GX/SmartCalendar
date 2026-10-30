import { StyleSheet, Text, View, TextInput, Pressable, Alert, ScrollView, KeyboardAvoidingView, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { useAuth } from "./AuthContext";

export default function EditProfileScreen({navigation}){
    const {user, updateUser } = useAuth();

    const [name, setName] = useState(user?.name ?? '');
    const [username, setUsername] = useState(user?.username ?? '');
    const [email, setEmail] = useState(user?.email ?? '');

    const handleSave = async () => {
        const trimmedName = name.trim();
        const trimmedUsername = username.trim().replace(/^@/,'');
        const trimmedEmail = email.trim();

        if (!trimmedName || !trimmedUsername || !trimmedEmail){
            Alert.alert('Missing Information', 'Please fill in all fields.');
            return;
        }

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailPattern.test(trimmedEmail)){
            Alert.alert('Invalid Email', 'Please enter a valid email address.');
            return;
        }

        try {
            if (updateUser) {
                await updateUser({
                    name: trimmedName,
                    username: trimmedUsername,
                    email: trimmedEmail,
                });
            }

            Alert.alert('Profile Updated', 'Your profile has been updated.', [
                {
                    text: 'OK',
                    onPress: () => navigation.goBack(),
                },
            ]);
        } catch (error) {
            Alert.alert('Update Failed', error.message || 'Could not update profile.');
        }
    };

    return(
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding': undefined}
        >
            <ScrollView
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
            >
                <View style={styles.header}>
                    <Pressable
                        onPress={() => navigation.goBack()}
                        style={styles.backButton}
                    >
                        <Ionicons name="chevron-back" size={28} color="#222"/>
                    </Pressable>

                    <Text style={styles.title}>Edit Profile</Text>
                </View>

                <Text style={styles.subtitle}>Update your personal information</Text>

                <View style={styles.form}>
                    <Text style={styles.label}>Full Name</Text>
                    <View style={styles.inputContainer}>
                        <Ionicons name="person-outline" size={22} color="#777"/>

                        <TextInput
                            style={styles.input}
                            value={name}
                            onChangeText={setName}
                            placeholder="Enter your full name"
                            autoCapitalize="words"
                            autoCorrect={false}
                            returnKeyType="next"
                        />
                    </View>

                    <Text style={styles.label}>Username</Text>
                    <View style={styles.inputContainer}>
                        <Ionicons name="at-outline" size={22} color="#777"/>

                        <TextInput
                            style={styles.input}
                            value={username}
                            onChangeText={setUsername}
                            placeholder="Enter your username"
                            autoCapitalize="none"
                            autoCorrect={false}
                            returnKeyType="next"
                        />
                    </View>

                    <Text style={styles.label}>Email Address</Text>
                    <View style={styles.inputContainer}>
                        <Ionicons name="mail-outline" size={22} color="#777"/>

                        <TextInput
                            style={styles.input}
                            value={email}
                            onChangeText={setEmail}
                            placeholder="Enter your email"
                            autoCapitalize="none"
                            autoCorrect={false}
                            autoComplete="email"
                            returnKeyType="done"
                        />
                    </View>
                </View>

                <Pressable style={styles.saveButton} onPress={handleSave}>
                    <Text style={styles.saveButtonText}>Save Changes</Text>
                </Pressable>

                <Pressable
                style={styles.cancelButton}
                onPress={() => navigation.goBack()}
                >
                    <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
            </ScrollView>
        </KeyboardAvoidingView>
    )
}

const styles = StyleSheet.create({
    container: {
        flex:1,
        backgroundColor: '#FFF',
    },

    content: {
        padding: 20,
        paddingBottom: 40,
    },

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 15,
        marginBottom: 10,
    },

    backButton: {
        padding: 5,
        marginRight: 10,
    },

    title:{
        fontSize: 28,
        fontWeight: 'bold',
        color: '#222',
    },

    subtitle: {
        fontSize: 15,
        color: '#777',
        marginBottom: 30,
    },

    form: {
        gap: 10,
    },

    label: {
        fontSize: 16,
        fontWeight: '600',
        color: '#333',
        marginTop: 12,
    },

    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#d6d6d6',
        borderRadius: 12,
        paddingHorizontal: 14,
        minHeight: 55,
        gap: 12,
    },

    input: {
        flex: 1,
        fontSize: 16,
        color: '#222',
        paddingVertical: 12,
    },

    saveButton: {
        backgroundColor: '#3976e8',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 35,
    },

    saveButtonText: {
        color: '#fff',
        fontSize: 17,
        fontWeight: 'bold',
    },

    cancelButton: {
        padding: 15,
        alignItems: 'center',
        marginTop: 5
    },

    cancelButtonText: {
        color: '#555',
        fontSize: 16,
        fontWeight: '600',
    },
});